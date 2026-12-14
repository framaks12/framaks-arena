import crypto from "crypto";
import {
  getDb,
  getSetting,
  newId,
  recordAudit,
  recordNotification,
} from "./db";
import { normalizeKenyanPhone } from "./rules";

export interface StkPushInitResult {
  paymentId: string;
  checkoutRequestId: string;
  merchantRequestId: string;
  environment: "sandbox" | "daraja_sandbox" | "production";
  customerMessage: string;
  isSimulated: boolean;
}

function getDarajaTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    now.getFullYear().toString() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds())
  );
}

/**
 * Initiates a Safaricom Daraja STK Push request.
 * - Uses server-side env credentials only (never exposed to frontend).
 * - If MPESA_MODE is 'sandbox' (or Daraja credentials are not set), runs the built-in
 *   interactive simulator so the user can test STK Push approval/cancellation end-to-end.
 * - When MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, and MPESA_PASSKEY are present and
 *   MPESA_MODE is 'daraja_sandbox' or 'production', calls Safaricom Daraja OAuth + STK Push APIs.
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
    throw new Error("Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678).");
  }

  const pkg = db
    .prepare("SELECT * FROM membership_packages WHERE id = ? AND is_active = 1")
    .get(params.packageId) as
    | { id: string; name: string; price_ksh: number; monthly_credits: number }
    | undefined;

  if (!pkg || pkg.price_ksh <= 0) {
    throw new Error("Select a valid paid membership package (Bronze, Silver, or Gold).");
  }

  // Duplicate pending protection within 60 seconds for same user & package
  const recentPending = db
    .prepare(
      `SELECT id, checkout_request_id, merchant_request_id, environment
       FROM mpesa_payments
       WHERE user_id = ? AND package_id = ? AND status = 'pending'
         AND datetime(created_at) > datetime('now', '-60 seconds')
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
      environment: recentPending.environment as StkPushInitResult["environment"],
      customerMessage: "An M-Pesa STK Push prompt is already active for this package. Complete it on your phone.",
      isSimulated: recentPending.environment === "sandbox",
    };
  }

  const modeSetting = getSetting("mpesa_mode", process.env.MPESA_MODE || "sandbox");
  const consumerKey = process.env.MPESA_CONSUMER_KEY || "";
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET || "";
  const passkey = process.env.MPESA_PASSKEY || "";
  const shortcode = process.env.MPESA_SHORTCODE || getSetting("mpesa_shortcode", "174379");
  const callbackUrl =
    process.env.MPESA_CALLBACK_URL || "https://arena.framaks.online/api/mpesa/callback";
  const transactionType = process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline";

  const hasLiveCreds = Boolean(consumerKey && consumerSecret && passkey);
  const useLiveDaraja =
    hasLiveCreds && (modeSetting === "production" || modeSetting === "daraja_sandbox");

  const paymentId = newId("pay");
  let checkoutRequestId = `ws_CO_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  let merchantRequestId = `MR_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  let customerMessage = `STK Push sent to +${normalizedPhone} for Framaks Arena ${pkg.name} (KSh ${pkg.price_ksh.toLocaleString()}).`;
  let environment: StkPushInitResult["environment"] = "sandbox";

  if (useLiveDaraja) {
    const baseUrl =
      modeSetting === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";
    environment = modeSetting === "production" ? "production" : "daraja_sandbox";

    const authHeader = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
    const tokenRes = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        headers: { Authorization: `Basic ${authHeader}` },
        cache: "no-store",
      }
    );

    if (!tokenRes.ok) {
      throw new Error("Unable to authenticate with Safaricom Daraja API. Check server credentials.");
    }
    const tokenData = (await tokenRes.json()) as { access_token: string };
    const timestamp = getDarajaTimestamp();
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");

    const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: transactionType,
        Amount: pkg.price_ksh,
        PartyA: normalizedPhone,
        PartyB: shortcode,
        PhoneNumber: normalizedPhone,
        CallBackURL: callbackUrl,
        AccountReference: `FRAMAKS-${pkg.id.toUpperCase()}`,
        TransactionDesc: `Framaks Arena ${pkg.name} Monthly Membership`,
      }),
    });

    const stkData = (await stkRes.json()) as {
      CheckoutRequestID?: string;
      MerchantRequestID?: string;
      CustomerMessage?: string;
      errorMessage?: string;
    };

    if (!stkRes.ok || !stkData.CheckoutRequestID) {
      throw new Error(stkData.errorMessage || "Daraja STK Push request failed.");
    }

    checkoutRequestId = stkData.CheckoutRequestID;
    merchantRequestId = stkData.MerchantRequestID || merchantRequestId;
    customerMessage = stkData.CustomerMessage || customerMessage;
  }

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
    checkoutRequestId,
    merchantRequestId,
    environment,
    "Awaiting M-Pesa PIN confirmation"
  );

  recordAudit(params.userId, "member", "MPESA_STK_INITIATED", "mpesa_payment", paymentId, {
    package_id: pkg.id,
    amount_ksh: pkg.price_ksh,
    phone: normalizedPhone,
    environment,
  });

  return {
    paymentId,
    checkoutRequestId,
    merchantRequestId,
    environment,
    customerMessage,
    isSimulated: !useLiveDaraja,
  };
}

/**
 * Verifies a Daraja callback payload (real Safaricom or sandbox simulator),
 * prevents duplicate receipts/processing, activates or queues membership per policy,
 * allocates monthly credits, sends email notification, and writes audit logs.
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
        user_id: string;
        package_id: string;
        amount_ksh: number;
        status: string;
        phone_number: string;
      }
    | undefined;

  if (!payment) {
    return { ok: false, reason: "Unknown CheckoutRequestID" };
  }

  // Idempotency: prevent double credit allocation on duplicate Safaricom callbacks
  if (payment.status === "completed") {
    return { ok: true, alreadyProcessed: true, paymentId: payment.id };
  }

  if (payload.resultCode !== 0) {
    const failedStatus = payload.resultCode === 1032 ? "cancelled" : "failed";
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

    recordAudit(payment.user_id, "system", "MPESA_PAYMENT_FAILED", "mpesa_payment", payment.id, {
      resultCode: payload.resultCode,
      resultDesc: payload.resultDesc,
    });
    return { ok: true, status: failedStatus, paymentId: payment.id };
  }

  // Verify amount matches package price
  if (payload.amountPaid !== undefined && payload.amountPaid < payment.amount_ksh) {
    db.prepare(
      `UPDATE mpesa_payments SET status = 'failed', result_desc = ? WHERE id = ?`
    ).run("Amount paid does not match package fee", payment.id);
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

  const tx = db.transaction(() => {
    // Expire any previous active membership when upgrading/renewing (unused monthly credits expire)
    if (!requireApproval) {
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
  });

  tx();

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
    paymentId: payment.id,
    membershipId,
    membershipStatus,
    receipt,
    creditsAllocated: creditsRemaining,
  };
}
