import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireAuth } from "@/lib/auth";
import { getDb, getUserActiveMembership, getUserLoyaltySummary } from "@/lib/db";
import { getPlayerRankings } from "@/lib/rankings";

export async function GET() {
  try {
    const user = await requireAuth();
    const db = getDb();

    const qrDataUrl = await QRCode.toDataURL(user.qr_token, {
      width: 260,
      margin: 2,
      color: {
        dark: "#09090B",
        light: "#F6E7B9",
      },
    });

    const membership = getUserActiveMembership(user.id);
    const membershipHistory = db
      .prepare(
        `SELECT m.*, p.name as package_name, p.price_ksh
         FROM memberships m
         JOIN membership_packages p ON p.id = m.package_id
         WHERE m.user_id = ?
         ORDER BY datetime(m.created_at) DESC
         LIMIT 15`
      )
      .all(user.id);

    const loyaltySummary = getUserLoyaltySummary(user.id);
    const loyaltyHistory = db
      .prepare(
        `SELECT * FROM loyalty_transactions
         WHERE user_id = ?
         ORDER BY datetime(created_at) DESC
         LIMIT 30`
      )
      .all(user.id);

    const games = db
      .prepare(
        `SELECT g.*, t.table_number, t.name as table_name
         FROM games g
         JOIN pool_tables t ON t.id = g.table_id
         WHERE g.player1_user_id = ? OR g.player2_user_id = ?
         ORDER BY datetime(COALESCE(g.completed_at, g.started_at)) DESC
         LIMIT 30`
      )
      .all(user.id, user.id);

    const reservations = db
      .prepare(
        `SELECT r.*, t.table_number, t.name as table_name
         FROM reservations r
         JOIN pool_tables t ON t.id = r.table_id
         WHERE r.user_id = ?
         ORDER BY r.booking_date DESC, r.start_time DESC
         LIMIT 20`
      )
      .all(user.id);

    const payments = db
      .prepare(
        `SELECT p.*, pk.name as package_name
         FROM mpesa_payments p
         LEFT JOIN membership_packages pk ON pk.id = p.package_id
         WHERE p.user_id = ?
         ORDER BY datetime(p.created_at) DESC
         LIMIT 25`
      )
      .all(user.id);

    const competitions = db
      .prepare(
        `SELECT r.*, c.name, c.type, c.format, c.status as competition_status, c.start_date, c.prize_description
         FROM competition_registrations r
         JOIN competitions c ON c.id = r.competition_id
         WHERE r.user_id = ?
         ORDER BY c.start_date DESC`
      )
      .all(user.id);

    const matchResults = db
      .prepare(
        `SELECT m.*, c.name as competition_name,
                p1.full_name as player1_name, p2.full_name as player2_name,
                w.full_name as winner_name
         FROM competition_matches m
         JOIN competitions c ON c.id = m.competition_id
         LEFT JOIN users p1 ON p1.id = m.player1_id
         LEFT JOIN users p2 ON p2.id = m.player2_id
         LEFT JOIN users w ON w.id = m.winner_id
         WHERE m.player1_id = ? OR m.player2_id = ?
         ORDER BY datetime(COALESCE(m.confirmed_at, m.scheduled_at)) DESC
         LIMIT 20`
      )
      .all(user.id, user.id);

    const notifications = db
      .prepare(
        `SELECT * FROM notifications
         WHERE user_id = ?
         ORDER BY datetime(created_at) DESC
         LIMIT 20`
      )
      .all(user.id);

    const rankings = getPlayerRankings("overall");
    const playerRanking = rankings.find((r) => r.userId === user.id) || null;

    return NextResponse.json({
      user,
      qrDataUrl,
      membership,
      membershipHistory,
      loyaltySummary,
      loyaltyHistory,
      games,
      reservations,
      payments,
      competitions,
      matchResults,
      notifications,
      playerRanking,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 500 });
  }
}
