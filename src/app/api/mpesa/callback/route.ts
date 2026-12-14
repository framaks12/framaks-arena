import { NextResponse } from "next/server";
import { processMpesaCallback } from "@/lib/mpesa";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

/**
 * Handles BOTH:
 * 1. Official Safaricom Daraja STK Push callback payload (`Body.stkCallback`)
 * 2. Built-in Sandbox simulator confirmation (`{ checkoutRequestId, simulateOutcome }`)
 *    — only allowed for payments created in 'sandbox' environment by the owning user or staff!
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Case 1: Official Safaricom Daraja Callback format
    if (body?.Body?.stkCallback) {
      const expectedSecret = process.env.MPESA_CALLBACK_SECRET;
      if (expectedSecret) {
        const provided = req.headers.get("x-callback-secret") || new URL(req.url).searchParams.get("secret");
        if (provided !== expectedSecret) {
          return NextResponse.json({ error: "Invalid callback signature" }, { status: 403 });
        }
      }

      const cb = body.Body.stkCallback;
      const items: { Name: string; Value?: string | number }[] =
        cb.CallbackMetadata?.Item || [];
      const findItem = (name: string) => items.find((i) => i.Name === name)?.Value;

      const receipt = findItem("MpesaReceiptNumber")
        ? String(findItem("MpesaReceiptNumber"))
        : undefined;
      const amount = findItem("Amount") ? Number(findItem("Amount")) : undefined;

      const result = processMpesaCallback({
        checkoutRequestId: cb.CheckoutRequestID,
        resultCode: Number(cb.ResultCode),
        resultDesc: String(cb.ResultDesc || ""),
        mpesaReceiptNumber: receipt,
        amountPaid: amount,
        rawBody: body,
      });

      return NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted", ...result });
    }

    // Case 2: Interactive Sandbox Simulator callback
    if (body?.checkoutRequestId && body?.simulateOutcome) {
      const user = await getCurrentUser();
      if (!user) {
        return NextResponse.json({ error: "Authentication required" }, { status: 401 });
      }
      const db = getDb();
      const payment = db
        .prepare("SELECT user_id, environment, amount_ksh FROM mpesa_payments WHERE checkout_request_id = ?")
        .get(body.checkoutRequestId) as
        | { user_id: string; environment: string; amount_ksh: number }
        | undefined;

      if (!payment || payment.environment !== "sandbox") {
        return NextResponse.json(
          { error: "Sandbox simulation is only permitted for sandbox STK requests." },
          { status: 403 }
        );
      }
      if (payment.user_id !== user.id && user.role !== "super_admin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const outcome = body.simulateOutcome as "success" | "cancelled" | "failed";
      const resultCode = outcome === "success" ? 0 : outcome === "cancelled" ? 1032 : 1;
      const resultDesc =
        outcome === "success"
          ? "The service request is processed successfully."
          : outcome === "cancelled"
          ? "Request cancelled by user"
          : "The balance is insufficient for the transaction";

      const result = processMpesaCallback({
        checkoutRequestId: body.checkoutRequestId,
        resultCode,
        resultDesc,
        amountPaid: outcome === "success" ? payment.amount_ksh : undefined,
        rawBody: { simulated: true, outcome },
      });

      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Invalid callback payload" }, { status: 400 });
  } catch (err) {
    console.error("M-Pesa callback error:", err);
    return NextResponse.json({ error: "Callback processing error" }, { status: 500 });
  }
}
