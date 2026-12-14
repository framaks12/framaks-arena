import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import {
  expireOutdatedMemberships,
  getAllSettings,
  getDb,
  getUserActiveMembership,
  getUserLoyaltySummary,
} from "@/lib/db";

export async function GET() {
  try {
    await requireRole(["super_admin", "accountant", "branch_manager"]);
    expireOutdatedMemberships();
    const db = getDb();

    // Financial KPIs (Section 13 — separated by subscription vs walk-in, M-Pesa vs cash)
    const revDaily = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND date(COALESCE(completed_at, created_at)) = date('now')`
        )
        .get() as { total: number }
    ).total;

    const revWeekly = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND datetime(COALESCE(completed_at, created_at)) >= datetime('now', '-7 days')`
        )
        .get() as { total: number }
    ).total;

    const revMonthly = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND datetime(COALESCE(completed_at, created_at)) >= datetime('now', '-30 days')`
        )
        .get() as { total: number }
    ).total;

    const subscriptionRevenue = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND payment_type = 'subscription'`
        )
        .get() as { total: number }
    ).total;

    const walkInRevenue = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND payment_type = 'walk_in_game'`
        )
        .get() as { total: number }
    ).total;

    const mpesaCollections = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND payment_method = 'mpesa'`
        )
        .get() as { total: number }
    ).total;

    const cashCollections = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND payment_method = 'cash'`
        )
        .get() as { total: number }
    ).total;

    const refundedTotal = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'refunded'`
        )
        .get() as { total: number }
    ).total;

    const paymentStatusCounts = db
      .prepare(
        `SELECT status, COUNT(*) as count, COALESCE(SUM(amount_ksh), 0) as total
         FROM mpesa_payments GROUP BY status`
      )
      .all();

    const membershipCounts = db
      .prepare(
        `SELECT status, COUNT(*) as count FROM memberships GROUP BY status`
      )
      .all();

    const loyaltyTotals = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN points > 0 THEN points ELSE 0 END), 0) as issued,
           COALESCE(SUM(CASE WHEN points < 0 THEN ABS(points) ELSE 0 END), 0) as redeemed
         FROM loyalty_transactions`
      )
      .get() as { issued: number; redeemed: number };

    const tableUtilization = db
      .prepare(
        `SELECT t.id, t.table_number, t.name, t.status,
                COUNT(g.id) as games_played,
                COALESCE(SUM(g.player1_credits_deducted + g.player2_credits_deducted), 0) as credits_used,
                COALESCE(SUM(g.player1_cash_ksh + g.player2_cash_ksh), 0) as cash_generated
         FROM pool_tables t
         LEFT JOIN games g ON g.table_id = t.id AND g.status = 'completed'
         GROUP BY t.id
         ORDER BY t.table_number ASC`
      )
      .all();

    const staffActivity = db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.role, u.status,
                (SELECT COUNT(*) FROM games g WHERE g.recorded_by = u.id) as games_recorded,
                (SELECT COUNT(*) FROM audit_logs a WHERE a.actor_user_id = u.id) as actions_logged
         FROM users u
         WHERE u.role != 'member'
         ORDER BY u.role ASC, u.full_name ASC`
      )
      .all();

    const rawMembers = db
      .prepare(
        `SELECT id, member_code, qr_token, full_name, nickname, email, phone, status, created_at
         FROM users
         WHERE role = 'member'
         ORDER BY datetime(created_at) DESC`
      )
      .all() as {
      id: string;
      member_code: string;
      qr_token: string;
      full_name: string;
      nickname: string | null;
      email: string;
      phone: string;
      status: string;
      created_at: string;
    }[];

    const members = rawMembers.map((m) => ({
      ...m,
      membership: getUserActiveMembership(m.id),
      loyalty: getUserLoyaltySummary(m.id),
    }));

    const pendingMemberships = db
      .prepare(
        `SELECT m.*, u.full_name, u.member_code, u.phone, p.name as package_name, p.price_ksh
         FROM memberships m
         JOIN users u ON u.id = m.user_id
         JOIN membership_packages p ON p.id = m.package_id
         WHERE m.status = 'pending_approval'
         ORDER BY datetime(m.created_at) DESC`
      )
      .all();

    const allMemberships = db
      .prepare(
        `SELECT m.*, u.full_name, u.member_code, p.name as package_name, p.price_ksh
         FROM memberships m
         JOIN users u ON u.id = m.user_id
         JOIN membership_packages p ON p.id = m.package_id
         ORDER BY datetime(m.created_at) DESC
         LIMIT 40`
      )
      .all();

    const recentPayments = db
      .prepare(
        `SELECT p.*, u.full_name, u.member_code, pk.name as package_name
         FROM mpesa_payments p
         LEFT JOIN users u ON u.id = p.user_id
         LEFT JOIN membership_packages pk ON pk.id = p.package_id
         ORDER BY datetime(p.created_at) DESC
         LIMIT 40`
      )
      .all();

    const auditLogs = db
      .prepare(
        `SELECT a.*, u.full_name as actor_name
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_user_id
         ORDER BY datetime(a.created_at) DESC
         LIMIT 50`
      )
      .all();

    const merchRevenue = (
      db
        .prepare(
          `SELECT COALESCE(SUM(amount_ksh), 0) as total FROM mpesa_payments
           WHERE status = 'completed' AND payment_type = 'merchandise'`
        )
        .get() as { total: number }
    ).total;

    const merchOrders = db
      .prepare("SELECT * FROM merch_orders ORDER BY datetime(created_at) DESC LIMIT 40")
      .all();

    const packages = db
      .prepare("SELECT * FROM membership_packages ORDER BY booking_priority DESC")
      .all();
    const poolTables = db
      .prepare("SELECT * FROM pool_tables ORDER BY table_number ASC")
      .all();

    const branches = db.prepare("SELECT * FROM branches ORDER BY status ASC, name ASC").all();
    const settings = getAllSettings();
    const totalGames = (
      db.prepare("SELECT COUNT(*) as c FROM games WHERE status = 'completed'").get() as { c: number }
    ).c;

    return NextResponse.json({
      financials: {
        revDaily,
        revWeekly,
        revMonthly,
        subscriptionRevenue,
        walkInRevenue,
        merchRevenue,
        mpesaCollections,
        cashCollections,
        refundedTotal,
        paymentStatusCounts,
        membershipCounts,
        loyaltyTotals,
        totalGames,
      },
      tableUtilization,
      poolTables,
      packages,
      staffActivity,
      members,
      pendingMemberships,
      allMemberships,
      recentPayments,
      merchOrders,
      auditLogs,
      branches,
      settings,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    return NextResponse.json(
      { error: msg },
      { status: msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 500 }
    );
  }
}
