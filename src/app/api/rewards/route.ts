import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  getDb,
  getSetting,
  getUserLoyaltySummary,
  newId,
  recordAudit,
  recordNotification,
} from "@/lib/db";

export async function GET() {
  try {
    const user = await requireAuth();
    const db = getDb();
    const summary = getUserLoyaltySummary(user.id);
    const transactions = db
      .prepare(
        `SELECT * FROM loyalty_transactions
         WHERE user_id = ?
         ORDER BY datetime(created_at) DESC
         LIMIT 50`
      )
      .all(user.id);

    return NextResponse.json({ summary, transactions });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 500 });
  }
}

export async function POST() {
  try {
    const user = await requireAuth();
    const db = getDb();
    const pointsCost = Number(getSetting("points_for_free_game", "30"));
    const gamePrice = Number(getSetting("walk_in_game_price", "30"));

    const summary = getUserLoyaltySummary(user.id);
    if (summary.balance < pointsCost) {
      return NextResponse.json(
        {
          error: `You need at least ${pointsCost} points to redeem a free game (current balance: ${summary.balance} pts).`,
        },
        { status: 400 }
      );
    }

    const voucherCode = `FREE-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const newBalance = summary.balance - pointsCost;
    const txId = newId("loy");

    db.prepare(
      `INSERT INTO loyalty_transactions
       (id, user_id, type, points, balance_after, description, created_by)
       VALUES (?, ?, 'redeemed', ?, ?, ?, ?)`
    ).run(
      txId,
      user.id,
      -pointsCost,
      newBalance,
      `Redeemed ${pointsCost} pts for 1 Free Game Voucher (${voucherCode} — KSh ${gamePrice} value)`,
      user.id
    );

    recordNotification(
      user.id,
      "rewards_redemption",
      `Framaks Rewards Redeemed — Voucher ${voucherCode}`,
      `You redeemed ${pointsCost} Framaks Rewards points for 1 Free Game worth KSh ${gamePrice}. Present code ${voucherCode} or your QR membership card to any Pool Attendant. Remaining balance: ${newBalance} points.`
    );

    recordAudit(user.id, user.role, "LOYALTY_POINTS_REDEEMED", "loyalty_transaction", txId, {
      points: -pointsCost,
      voucherCode,
      newBalance,
    });

    return NextResponse.json({
      ok: true,
      voucherCode,
      newBalance,
      summary: getUserLoyaltySummary(user.id),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Redemption failed";
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 400 });
  }
}
