import crypto from "crypto";
import {
  getDb,
  getSetting,
  newId,
  recordAudit,
  recordNotification,
} from "./db";
import { normalizeKenyanPhone } from "./rules";

export type MpesaEnvironment = "sandbox" | "daraja_sandbox" | "production";

export interface StkPushInitResult {
  paymentId: string;
  checkoutRequestId: string;
  merchantRequestId: string;
  environment: MpesaEnvironment;
  customerMessage: string;
  isSimulated: boolean;
}

export interface DarajaConfigSnapshot {
  mode: MpesaEnvironment;
  baseUrl: string;
  shortcode: string;
  partyB: string;
  transactionType: string;
  callbackUrl: string;
  hasConsumerKey: boolean;
  hasConsumerSecret: boolean;
  hasPasskey: boolean;
  hasCallbackSecret: boolean;
  isLiveReady: boolean;
}

/**
 * Generates Safaricom Daraja timestamp (YYYYMMDDHHmmss) strictly in
 * East Africa Time (Africa/Nairobi, UTC+3) regardless of server timezone.
 */
export function getDarajaTimestamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}${get("month")}${get("day")}${hour}${get("minute")}${get("second")}`;
}

/**
 * Resolves effective Daraja configuration.
 * Server environment variables (.env) take priority so switching MPESA_MODE="production"
 * in Namecheap cPanel .env activates live Safaricom Daraja immediately.
 */
export function getDarajaConfig(): DarajaConfigSnapshot & {
  consumerKey: string;
  consumerSecret: string;
  passkey: string;
  callbackSecret: string;
} {
  const rawMode = (
    process.env.MPESA_MODE ||
    getSetting("mpesa_mode", "sandbox") ||
    "sandbox"
  )
    .trim()
    .toLowerCase();

  const mode: MpesaEnvironment =
    rawMode === "production"
      ? "production"
      : rawMode === "daraja_sandbox"
      ? "daraja_sandbox"
      : "sandbox";

  const consumerKey = (process.env.MPESA_CONSUMER_KEY || "").trim();
  const consumerSecret = (process.env.MPESA_CONSUMER_SECRET || "").trim();
  const passkey = (process.env.MPESA_PASSKEY || "").trim();
  const shortcode = (
    process.env.MPESA_SHORTCODE ||
    getSetting("mpesa_shortcode", "174379")
  ).trim();
  const partyB = (process.env.MPESA_PARTY_B || shortcode).trim();
  const transactionType = (
    process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline"
  ).trim();
  const callbackSecret = (process.env.MPESA_CALLBACK_SECRET || "").trim();

  const baseCallbackUrl = (
    process.env.MPESA_CALLBACK_URL ||
    `${(process.env.NEXT_PUBLIC_APP_URL || "https://arena.framaks.online").replace(/\/$/, "")}/api/mpesa/callback`
  ).trim();

  // Attach callback verification secret as query param if configured and not already in URL
  const callbackUrl =
    callbackSecret && !baseCallbackUrl.includes("secret=")
      ? `${baseCallbackUrl}${baseCallbackUrl.includes("?") ? "&" : "?"}secret=${encodeURIComponent(callbackSecret)}`
      : baseCallbackUrl;

  const baseUrl =
    mode === "production"
      ? "https://api.safaricom.co.ke"
      : "https://sandbox.safaricom.co.ke";

  const hasConsumerKey = Boolean(consumerKey);
  const hasConsumerSecret = Boolean(consumerSecret);
  const hasPasskey = Boolean(passkey);
  const isLiveReady =
    hasConsumerKey &&
    hasConsumerSecret &&
    hasPasskey &&
    Boolean(shortcode) &&
    (mode === "production" || mode === "daraja_sandbox");

  return {
    mode,
    baseUrl,
    shortcode,
    partyB,
    transactionType,
    callbackUrl,
    consumerKey,
    consumerSecret,
    passkey,
    callbackSecret,
    hasConsumerKey,
    hasConsumerSecret,
    hasPasskey,
    hasCallbackSecret: Boolean(callbackSecret),
    isLiveReady,
  };
}

/**
 * Fetches a fresh Safaricom Daraja OAuth access token.
 */
export async function fetchDarajaAccessToken(): Promise<{
  accessToken: string;
  config: ReturnType<typeof getDarajaConfig>;
}> {
  const config = getDarajaConfig();
  if (!config.consumerKey || !config.consumerSecret) {
    throw new Error(
      "Missing Safaricom Daraja Consumer Key or Consumer Secret in server .env configuration."
    );
  }

  const authHeader = Buffer.from(
    `${config.consumerKey}:${config.consumerSecret}`
  ).toString("base64");

  const tokenRes = await fetch(
    `${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method: "GET",
      headers: { Authorization: `Basic ${authHeader}` },
      cache: "no-store",
    }
  );

  const rawText = await tokenRes.text();
  let tokenData: { access_token?: string; errorMessage?: string } = {};
  try {
    tokenData = JSON.parse(rawText);
  } catch {
    // non-JSON error from upstream
  }

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.errorMessage ||
        `Safaricom Daraja OAuth failed (HTTP ${tokenRes.status}). Check MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, and MPESA_MODE.`
    );
  }

  return { accessToken: tokenData.access_token, config };
}

function sanitizeAccountRef(raw: string): string {
  // Safaricom Daraja strictly limits AccountReference to 12 alphanumeric characters
  const cleaned = raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return (cleaned || "FRAMAKS").slice(0, 12);
}

function sanitizeTransactionDesc(raw: string): string {
  // Daraja TransactionDesc max 13 chars recommended, safe alphanumeric/spaces
  const cleaned = raw.replace(/[^A-Za-z0-9 ]/g, "").trim();
  return (cleaned || "FramaksPay").slice(0, 13);
}

/**
 * Shared low-level Daraja STK Push sender used by both Memberships and Jersey Shop.
 */
async function dispatchDarajaStkPush(params: {
  phone: string;
  amountKsh: number;
  accountReference: string;
  transactionDesc: string;
}): Promise<{
  checkoutRequestId: string;
  merchantRequestId: string;
  customerMessage: string;
  environment: MpesaEnvironment;
  isSimulated: boolean;
}> {
  const config = getDarajaConfig();

  // If mode is explicitly 'production' or 'daraja_sandbox', require valid credentials (never silently simulate!)
  if (config.mode === "production" || config.mode === "daraja_sandbox") {
    if (!config.hasConsumerKey || !config.hasConsumerSecret || !config.hasPasskey) {
      throw new Error(
        `MPESA_MODE is set to "${config.mode}", but Daraja credentials (MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_PASSKEY) are incomplete in .env.`
      );
    }

    const { accessToken } = await fetchDarajaAccessToken();
    const timestamp = getDarajaTimestamp();
    const password = Buffer.from(
      `${config.shortcode}${config.passkey}${timestamp}`
    ).toString("base64");

    const stkRes = await fetch(`${config.baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: config.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: config.transactionType,
        Amount: Math.round(params.amountKsh),
        PartyA: params.phone,
        PartyB: config.partyB,
        PhoneNumber: params.phone,
        CallBackURL: config.callbackUrl,
        AccountReference: sanitizeAccountRef(params.accountReference),
        TransactionDesc: sanitizeTransactionDesc(params.transactionDesc),
      }),
      cache: "no-store",
    });

    const stkData = (await stkRes.json().catch(() => ({}))) as {
      CheckoutRequestID?: string;
      MerchantRequestID?: string;
      CustomerMessage?: string;
      ResponseCode?: string;
      errorMessage?: string;
      ResponseDescription?: string;
    };

    if (!stkRes.ok || !stkData.CheckoutRequestID || (stkData.ResponseCode && stkData.ResponseCode !== "0")) {
      throw new Error(
        stkData.errorMessage ||
          stkData.ResponseDescription ||
          `Safaricom Daraja STK Push failed (HTTP ${stkRes.status}).`
      );
    }

    return {
      checkoutRequestId: stkData.CheckoutRequestID,
      merchantRequestId: stkData.MerchantRequestID || `MR_${Date.now()}`,
      customerMessage:
        stkData.CustomerMessage ||
        `M-Pesa PIN prompt sent to +${params.phone} for KSh ${params.amountKsh.toLocaleString()}.`,
      environment: config.mode,
      isSimulated: false,
    };
  }

  // Built-in interactive sandbox simulator (only when MPESA_MODE="sandbox")
  return {
    checkoutRequestId: `ws_CO_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    merchantRequestId: `MR_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
    customerMessage: `Sandbox STK Push sent to +${params.phone} for KSh ${params.amountKsh.toLocaleString()}.`,
    environment: "sandbox",
    isSimulated: true,
  };
}

/**
 * Initiates a Monthly Membership STK Push (Bronze / Silver / Gold).
 */
export async function initiateMpesaStkPush(params: {
  userId: string;
  packageId: string;
  phoneNumber: string;
  branchId?: string | null;
}): Promise<StkPushInitResult> {
  const db = getDb();
  const normalizedPhone = normalizeKenyanPhone(params.phoneNumber);
  if (!normalizedPhone) {
    throw new Error(
      "Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678)."
    );
  }

  const pkg = db
    .prepare("SELECT * FROM membership_packages WHERE id = ? AND is_active = 1")
    .get(params.packageId) as
    | { id: string; name: string; price_ksh: number; monthly_credits: number }
    | undefined;

  if (!pkg || pkg.price_ksh <= 0) {
    throw new Error("Select a valid paid membership package (Bronze, Silver, or Gold).");
  }

  // Duplicate pending protection within 45 seconds for same user & package
  const recentPending = db
    .prepare(
      `SELECT id, checkout_request_id, merchant_request_id, environment
       FROM mpesa_payments
       WHERE user_id = ? AND package_id = ? AND payment_type = 'subscription' AND status = 'pending'
         AND datetime(created_at) > datetime('now', '-45 seconds')
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(params.userId, pkg.id) as
    | { id: string; checkout_request_id: string; merchant_request_id: string; environment: string }
    | undefined;

  if (recentPending) {
    return {
      paymentId: recentPending.id,
      checkoutRequestId: recentPending.checkout_request_id,
      merchantRequestId: recentPending.merchant_request_id,
      environment: recentPending.environment as MpesaEnvironment,
      customerMessage:
        "An M-Pesa PIN prompt is already active for this package. Enter your M-Pesa PIN on your phone.",
      isSimulated: recentPending.environment === "sandbox",
    };
  }

  const dispatched = await dispatchDarajaStkPush({
    phone: normalizedPhone,
    amountKsh: pkg.price_ksh,
    accountReference: `FA${pkg.id.toUpperCase()}`,
    transactionDesc: `Framaks ${pkg.name}`,
  });

  const paymentId = newId("pay");
  db.prepare(
    `INSERT INTO mpesa_payments
     (id, user_id, package_id, branch_id, phone_number, amount_ksh, checkout_request_id, merchant_request_id, status, payment_method, payment_type, environment, result_desc)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'mpesa', 'subscription', ?, ?)`
  ).run(
    paymentId,
    params.userId,
    pkg.id,
    params.branchId || "branch-nairobi-flagship",
    normalizedPhone,
    pkg.price_ksh,
    dispatched.checkoutRequestId,
    dispatched.merchantRequestId,
    dispatched.environment,
    "Awaiting M-Pesa PIN confirmation"
  );

  recordAudit(params.userId, "member", "MPESA_STK_INITIATED", "mpesa_payment", paymentId, {
    package_id: pkg.id,
    amount_ksh: pkg.price_ksh,
    phone: normalizedPhone,
    environment: dispatched.environment,
  });

  return {
    paymentId,
    ...dispatched,
  };
}

/**
 * Initiates a Live or Sandbox STK Push for an Official Framaks Arena Jersey Order (KSh 2,500 x qty).
 */
export async function initiateMerchMpesaStkPush(params: {
  orderId: string;
  orderCode: string;
  userId: string | null;
  phoneNumber: string;
  amountKsh: number;
  summary: string;
}): Promise<StkPushInitResult> {
  const db = getDb();
  const normalizedPhone = normalizeKenyanPhone(params.phoneNumber);
  if (!normalizedPhone) {
    throw new Error("Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678).");
  }

  const dispatched = await dispatchDarajaStkPush({
    phone: normalizedPhone,
    amountKsh: params.amountKsh,
    accountReference: params.orderCode,
    transactionDesc: "FramaksMerch",
  });

  const paymentId = newId("pay");
  db.transaction(() => {
    db.prepare(
      `UPDATE merch_orders SET mpesa_checkout_id = ?, payment_status = 'pending' WHERE id = ?`
    ).run(dispatched.checkoutRequestId, params.orderId);

    db.prepare(
      `INSERT INTO mpesa_payments
       (id, user_id, branch_id, phone_number, amount_ksh, checkout_request_id, merchant_request_id, status, payment_method, payment_type, environment, result_desc)
       VALUES (?, ?, 'branch-nairobi-flagship', ?, ?, ?, ?, 'pending', 'mpesa', 'merchandise', ?, ?)`
    ).run(
      paymentId,
      params.userId,
      normalizedPhone,
      params.amountKsh,
      dispatched.checkoutRequestId,
      dispatched.merchantRequestId,
      dispatched.environment,
      params.summary
    );
  })();

  recordAudit(params.userId, params.userId ? "member" : "guest", "MERCH_STK_INITIATED", "merch_order", params.orderId, {
    orderCode: params.orderCode,
    amount_ksh: params.amountKsh,
    phone: normalizedPhone,
    environment: dispatched.environment,
  });

  return {
    paymentId,
    ...dispatched,
  };
}

/**
 * Live Safaricom STK Push Query (mpesa/stkpushquery/v1/query) fallback.
 * Checks Safaricom directly if the callback has not arrived yet.
 */
export async function queryDarajaStkStatus(checkoutRequestId: string) {
  const db = getDb();
  const payment = db
    .prepare("SELECT * FROM mpesa_payments WHERE checkout_request_id = ?")
    .get(checkoutRequestId) as
    | {
        id: string;
        status: string;
        environment: string;
        amount_ksh: number;
        mpesa_receipt_number: string | null;
        result_desc: string | null;
      }
    | undefined;

  if (!payment) {
    throw new Error("Payment reference not found.");
  }
  if (payment.status !== "pending") {
    return { status: payment.status, payment };
  }
  if (payment.environment === "sandbox") {
    return { status: "pending", payment, note: "Sandbox payment awaiting simulator click." };
  }

  const { accessToken, config } = await fetchDarajaAccessToken();
  const timestamp = getDarajaTimestamp();
  const password = Buffer.from(
    `${config.shortcode}${config.passkey}${timestamp}`
  ).toString("base64");

  const res = await fetch(`${config.baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      BusinessShortCode: config.shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    ResultCode?: string | number;
    ResultDesc?: string;
    errorCode?: string;
    errorMessage?: string;
  };

  // Safaricom returns errorCode "500.001.1001" while the prompt is still in progress on the customer's handset
  if (data.errorCode === "500.001.1001" || data.ResultCode === undefined) {
    return {
      status: "pending",
      payment,
      darajaMessage: data.errorMessage || "Still waiting for M-Pesa PIN entry on handset.",
    };
  }

  const resultCode = Number(data.ResultCode);
  const processed = processMpesaCallback({
    checkoutRequestId,
    resultCode,
    resultDesc: String(data.ResultDesc || ""),
    amountPaid: resultCode === 0 ? payment.amount_ksh : undefined,
    rawBody: { source: "stkpushquery", ...data },
  });

  const refreshed = db
    .prepare("SELECT * FROM mpesa_payments WHERE checkout_request_id = ?")
    .get(checkoutRequestId);

  return {
    status: processed.status || (resultCode === 0 ? "completed" : "failed"),
    payment: refreshed,
    processed,
  };
}

/**
 * Verifies a Daraja callback payload (real Safaricom or sandbox simulator),
 * handles BOTH Monthly Subscriptions and Official Jersey Shop orders,
 * prevents duplicate receipts/processing, activates membership or queues jersey printing,
 * sends notifications, and writes audit logs.
 */
export function processMpesaCallback(payload: {
  checkoutRequestId: string;
  resultCode: number;
  resultDesc: string;
  mpesaReceiptNumber?: string;
  amountPaid?: number;
  rawBody?: unknown;
}) {
  const db = getDb();

  const payment = db
    .prepare("SELECT * FROM mpesa_payments WHERE checkout_request_id = ?")
    .get(payload.checkoutRequestId) as
    | {
        id: string;
        user_id: string | null;
        package_id: string | null;
        payment_type: string;
        amount_ksh: number;
        status: string;
        phone_number: string;
      }
    | undefined;

  if (!payment) {
    return { ok: false, reason: "Unknown CheckoutRequestID" };
  }

  // Idempotency: prevent double credit allocation or duplicate processing on retried Safaricom callbacks
  if (payment.status === "completed") {
    return { ok: true, alreadyProcessed: true, status: "completed", paymentId: payment.id };
  }

  if (payload.resultCode !== 0) {
    const failedStatus = payload.resultCode === 1032 ? "cancelled" : "failed";
    db.transaction(() => {
      db.prepare(
        `UPDATE mpesa_payments
         SET status = ?, result_desc = ?, raw_callback_json = ?
         WHERE id = ?`
      ).run(
        failedStatus,
        payload.resultDesc || "Transaction failed",
        JSON.stringify(payload.rawBody || payload),
        payment.id
      );

      if (payment.payment_type === "merchandise") {
        db.prepare(
          `UPDATE merch_orders SET payment_status = 'failed' WHERE mpesa_checkout_id = ?`
        ).run(payload.checkoutRequestId);
      }
    })();

    recordAudit(payment.user_id, "system", "MPESA_PAYMENT_FAILED", "mpesa_payment", payment.id, {
      payment_type: payment.payment_type,
      resultCode: payload.resultCode,
      resultDesc: payload.resultDesc,
    });
    return { ok: true, status: failedStatus, paymentId: payment.id };
  }

  // Verify amount paid matches expected fee
  if (payload.amountPaid !== undefined && payload.amountPaid < payment.amount_ksh) {
    db.prepare(
      `UPDATE mpesa_payments SET status = 'failed', result_desc = ? WHERE id = ?`
    ).run("Amount paid does not match required amount", payment.id);
    return { ok: false, reason: "Amount mismatch" };
  }

  const receipt =
    payload.mpesaReceiptNumber ||
    `FA${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  // Duplicate receipt protection
  const duplicateReceipt = db
    .prepare("SELECT id FROM mpesa_payments WHERE mpesa_receipt_number = ? AND id != ?")
    .get(receipt, payment.id);
  if (duplicateReceipt) {
    return { ok: false, reason: "Duplicate M-Pesa receipt number rejected" };
  }

  // BRANCH A: OFFICIAL JERSEY MERCHANDISE ORDER
  if (payment.payment_type === "merchandise") {
    const order = db
      .prepare("SELECT * FROM merch_orders WHERE mpesa_checkout_id = ?")
      .get(payload.checkoutRequestId) as
      | {
          id: string;
          order_code: string;
          user_id: string | null;
          size: string;
          custom_back_name: string | null;
          total_ksh: number;
        }
      | undefined;

    db.transaction(() => {
      db.prepare(
        `UPDATE mpesa_payments
         SET status = 'completed',
             mpesa_receipt_number = ?,
             result_desc = ?,
             raw_callback_json = ?,
             completed_at = datetime('now')
         WHERE id = ?`
      ).run(
        receipt,
        payload.resultDesc || "The service request is processed successfully.",
        JSON.stringify(payload.rawBody || payload),
        payment.id
      );

      if (order) {
        db.prepare(
          `UPDATE merch_orders
           SET payment_status = 'paid',
               mpesa_receipt_number = ?,
               fulfillment_status = 'printing'
           WHERE id = ?`
        ).run(receipt, order.id);
      }
    })();

    if (order?.user_id) {
      recordNotification(
        order.user_id,
        "merch_order_confirmed",
        `Jersey Order Paid — ${order.order_code} (${receipt})`,
        `We received KSh ${order.total_ksh.toLocaleString()} via M-Pesa (Receipt ${receipt}) for your Framaks Arena Official Pro Jersey (Size ${order.size}${
          order.custom_back_name ? `, Back Name: "${order.custom_back_name}"` : ""
        }). Your jersey is now queued for custom printing.`
      );
    }

    recordAudit(
      payment.user_id,
      "system",
      "MERCH_MPESA_VERIFIED",
      "merch_order",
      order?.id || payment.id,
      { receipt, orderCode: order?.order_code, amount_ksh: payment.amount_ksh }
    );

    return {
      ok: true,
      status: "completed",
      paymentType: "merchandise",
      paymentId: payment.id,
      orderCode: order?.order_code,
      receipt,
    };
  }

  // BRANCH B: MONTHLY MEMBERSHIP SUBSCRIPTION
  const pkg = db
    .prepare("SELECT * FROM membership_packages WHERE id = ?")
    .get(payment.package_id) as {
    id: string;
    name: string;
    price_ksh: number;
    monthly_credits: number;
  };

  const requireApproval = getSetting("require_membership_approval", "0") === "1";
  const membershipStatus = requireApproval ? "pending_approval" : "active";
  const creditsRemaining = requireApproval ? 0 : pkg.monthly_credits;

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const membershipId = newId("mem");

  db.transaction(() => {
    // Expire any previous active membership when upgrading/renewing (unused monthly credits expire)
    if (!requireApproval && payment.user_id) {
      db.prepare(
        `UPDATE memberships SET status = 'expired' WHERE user_id = ? AND status = 'active'`
      ).run(payment.user_id);
    }

    db.prepare(
      `INSERT INTO memberships
       (id, user_id, package_id, status, credits_allocated, credits_remaining, starts_at, expires_at, payment_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      membershipId,
      payment.user_id,
      pkg.id,
      membershipStatus,
      pkg.monthly_credits,
      creditsRemaining,
      now.toISOString(),
      expiresAt.toISOString(),
      payment.id
    );

    db.prepare(
      `UPDATE mpesa_payments
       SET status = 'completed',
           membership_id = ?,
           mpesa_receipt_number = ?,
           result_desc = ?,
           raw_callback_json = ?,
           completed_at = datetime('now')
       WHERE id = ?`
    ).run(
      membershipId,
      receipt,
      payload.resultDesc || "The service request is processed successfully.",
      JSON.stringify(payload.rawBody || payload),
      payment.id
    );
  })();

  if (payment.user_id) {
    recordNotification(
      payment.user_id,
      "mpesa_payment_confirmation",
      `M-Pesa Payment Confirmed — Receipt ${receipt}`,
      `We received KSh ${payment.amount_ksh.toLocaleString()} for the ${pkg.name} monthly package (Receipt ${receipt}). ${
        requireApproval
          ? "Your membership is pending Super Admin verification."
          : `${pkg.monthly_credits} game credits have been added to your Framaks Arena account.`
      }`
    );
  }

  recordAudit(payment.user_id, "system", "MPESA_PAYMENT_VERIFIED", "mpesa_payment", payment.id, {
    receipt,
    package_id: pkg.id,
    membership_id: membershipId,
    membership_status: membershipStatus,
    credits_allocated: creditsRemaining,
  });

  return {
    ok: true,
    status: "completed",
    paymentType: "subscription",
    paymentId: payment.id,
    membershipId,
    membershipStatus,
    receipt,
    creditsAllocated: creditsRemaining,
  };
}
