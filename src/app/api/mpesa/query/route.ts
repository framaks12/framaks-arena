import { NextResponse } from "next/server";
import { queryDarajaStkStatus } from "@/lib/mpesa";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

/**
 * Live Safaricom STK Push status query fallback.
 * Allows members, merch buyers, or admins to verify a pending M-Pesa payment directly
 * with Safaricom Daraja if the webhook callback is delayed.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { checkoutRequestId?: string };
    if (!body.checkoutRequestId) {
      return NextResponse.json({ error: "checkoutRequestId required" }, { status: 400 });
    }

    const db = getDb();
    const payment = db
      .prepare("SELECT user_id, payment_type FROM mpesa_payments WHERE checkout_request_id = ?")
      .get(body.checkoutRequestId) as
      | { user_id: string | null; payment_type: string }
      | undefined;

    if (!payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    // Subscriptions require authenticated owner or admin; guest merch orders can check by their own unique checkoutRequestId
    if (payment.payment_type === "subscription") {
      const user = await getCurrentUser();
      if (!user || (payment.user_id !== user.id && user.role !== "super_admin")) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const result = await queryDarajaStkStatus(body.checkoutRequestId);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unable to query payment status";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
