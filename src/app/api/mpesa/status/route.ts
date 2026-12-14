import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(req: Request) {
  try {
    const user = await requireAuth();
    const { searchParams } = new URL(req.url);
    const checkoutRequestId = searchParams.get("checkoutRequestId");
    const db = getDb();

    if (checkoutRequestId) {
      const payment = db
        .prepare(
          `SELECT * FROM mpesa_payments
           WHERE checkout_request_id = ? AND (user_id = ? OR ? = 'super_admin')`
        )
        .get(checkoutRequestId, user.id, user.role);
      return NextResponse.json({ payment: payment || null });
    }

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
