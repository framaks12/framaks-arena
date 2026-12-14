import { NextResponse } from "next/server";
import { getCurrentUser, requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const checkoutRequestId = searchParams.get("checkoutRequestId");
    const db = getDb();

    if (checkoutRequestId) {
      const payment = db
        .prepare(
          `SELECT p.id, p.user_id, p.membership_id, p.package_id, p.amount_ksh,
                  p.checkout_request_id, p.mpesa_receipt_number, p.status,
                  p.payment_type, p.environment, p.result_desc, p.created_at, p.completed_at,
                  m.status as membership_status, m.credits_allocated, m.credits_remaining
           FROM mpesa_payments p
           LEFT JOIN memberships m ON m.id = p.membership_id
           WHERE p.checkout_request_id = ?`
        )
        .get(checkoutRequestId) as
        | {
            id: string;
            user_id: string | null;
            payment_type: string;
            status: string;
            mpesa_receipt_number: string | null;
            result_desc: string | null;
            amount_ksh: number;
            membership_status: string | null;
            credits_allocated: number | null;
            credits_remaining: number | null;
          }
        | undefined;

      if (!payment) {
        return NextResponse.json({ payment: null }, { status: 404 });
      }

      if (payment.payment_type === "subscription") {
        const user = await getCurrentUser();
        if (!user || (payment.user_id !== user.id && user.role !== "super_admin")) {
          return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
        }
      }

      return NextResponse.json({
        payment: {
          id: payment.id,
          status: payment.status,
          paymentType: payment.payment_type,
          amountKsh: payment.amount_ksh,
          receipt: payment.mpesa_receipt_number,
          resultDesc: payment.result_desc,
          membershipStatus: payment.membership_status,
          creditsAllocated: payment.credits_allocated,
          creditsRemaining: payment.credits_remaining,
        },
      });
    }

    const user = await requireAuth();
    const payments = db
      .prepare(
        `SELECT p.*, pk.name as package_name
         FROM mpesa_payments p
         LEFT JOIN membership_packages pk ON pk.id = p.package_id
         WHERE p.user_id = ?
         ORDER BY datetime(p.created_at) DESC
         LIMIT 50`
      )
      .all(user.id);

    return NextResponse.json({ payments });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 500 });
  }
}
