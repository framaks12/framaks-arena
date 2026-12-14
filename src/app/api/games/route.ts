import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import {
  getDb,
  getSetting,
  getUserActiveMembership,
  getUserLoyaltySummary,
  newId,
  recordAudit,
  recordNotification,
} from "@/lib/db";
import { calculatePlayerSettlement, PlayerType } from "@/lib/rules";

export async function GET(req: Request) {
  try {
    await requireRole(["pool_attendant", "super_admin", "branch_manager"]);
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const search = searchParams.get("search")?.trim() || "";

    const tables = db
      .prepare("SELECT * FROM pool_tables ORDER BY table_number ASC")
      .all() as {
      id: string;
      table_number: number;
      name: string;
      table_type: string;
      status: string;
    }[];

    const today = new Date().toISOString().slice(0, 10);

    const enrichedTables = tables.map((t) => {
      const activeGame = db
        .prepare(
          `SELECT * FROM games WHERE table_id = ? AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1`
        )
        .get(t.id);
      const nextReservation = db
        .prepare(
          `SELECT * FROM reservations
           WHERE table_id = ? AND booking_date = ? AND status IN ('confirmed', 'checked_in')
           ORDER BY start_time ASC LIMIT 1`
        )
        .get(t.id, today);
      const gamesToday = (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM games WHERE table_id = ? AND status = 'completed' AND date(completed_at) = date('now')`
          )
          .get(t.id) as { c: number }
      ).c;

      return {
        ...t,
        activeGame: activeGame || null,
        nextReservation: nextReservation || null,
        gamesToday,
      };
    });

    const recentGames = db
      .prepare(
        `SELECT g.*, t.table_number, t.name as table_name, u.full_name as recorded_by_name
         FROM games g
         JOIN pool_tables t ON t.id = g.table_id
         LEFT JOIN users u ON u.id = g.recorded_by
         ORDER BY datetime(COALESCE(g.completed_at, g.started_at)) DESC
         LIMIT 30`
      )
      .all();

    const todayReservations = db
      .prepare(
        `SELECT r.*, t.table_number, t.name as table_name
         FROM reservations r
         JOIN pool_tables t ON t.id = r.table_id
         WHERE r.booking_date >= ?
         ORDER BY r.booking_date ASC, r.start_time ASC, r.priority_rank ASC
         LIMIT 30`
      )
      .all(today);

    // Search members by name, email, phone, member_code, or scanned QR token
    let membersQuery = `
      SELECT id, member_code, qr_token, full_name, nickname, email, phone, status
      FROM users
      WHERE role = 'member'
    `;
    const params: string[] = [];
    if (search) {
      membersQuery += ` AND (lower(full_name) LIKE lower(?) OR lower(email) LIKE lower(?) OR phone LIKE ? OR upper(member_code) LIKE upper(?) OR upper(qr_token) = upper(?))`;
      const like = `%${search}%`;
      params.push(like, like, like, like, search);
    }
    membersQuery += ` ORDER BY full_name ASC LIMIT 25`;

    const rawMembers = db.prepare(membersQuery).all(...params) as {
      id: string;
      member_code: string;
      qr_token: string;
      full_name: string;
      nickname: string | null;
      email: string;
      phone: string;
      status: string;
    }[];

    const members = rawMembers.map((m) => ({
      ...m,
      membership: getUserActiveMembership(m.id),
      loyalty: getUserLoyaltySummary(m.id),
    }));

    return NextResponse.json({
      tables: enrichedTables,
      recentGames,
      todayReservations,
      members,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Error";
    return NextResponse.json(
      { error: msg },
      { status: msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 500 }
    );
  }
}

interface PlayerPayload {
  type: PlayerType;
  userId?: string | null;
  name?: string;
  redeemFreeGame?: boolean;
}

export async function POST(req: Request) {
  try {
    const staff = await requireRole(["pool_attendant", "super_admin", "branch_manager"]);
    const body = (await req.json()) as {
      action: "start" | "complete" | "quick_complete";
      tableId?: string;
      gameId?: string;
      idempotencyKey?: string;
      player1?: PlayerPayload;
      player2?: PlayerPayload;
      winnerSide?: "player1" | "player2" | null;
      cashPaymentMethod?: "cash" | "mpesa";
    };

    const db = getDb();
    const walkInPrice = Number(getSetting("walk_in_game_price", "30"));
    const pointsPerGame = Number(getSetting("points_per_game", "1"));
    const pointsForFreeGame = Number(getSetting("points_for_free_game", "30"));

    // Helper to resolve player profile from DB
    const resolvePlayer = (p: PlayerPayload, fallbackLabel: string) => {
      if (p.type === "walk_in" || !p.userId) {
        return {
          type: "walk_in" as PlayerType,
          userId: null as string | null,
          name: p.name?.trim() || fallbackLabel,
          membershipId: null as string | null,
          hasActiveCredits: false,
          creditsRemaining: 0,
          availablePoints: 0,
          redeemFreeGame: false,
        };
      }
      const u = db
        .prepare("SELECT id, full_name, status FROM users WHERE id = ?")
        .get(p.userId) as { id: string; full_name: string; status: string } | undefined;
      if (!u) {
        throw new Error(`Member not found for ${fallbackLabel}`);
      }
      const mem = getUserActiveMembership(u.id);
      const loy = getUserLoyaltySummary(u.id);
      const hasPaidCredits =
        mem.id !== null && mem.package_id !== "free" && mem.credits_remaining > 0;
      return {
        type: (hasPaidCredits ? "paid_member" : "free_member") as PlayerType,
        userId: u.id,
        name: u.full_name,
        membershipId: mem.id,
        hasActiveCredits: hasPaidCredits,
        creditsRemaining: mem.credits_remaining,
        availablePoints: loy.balance,
        redeemFreeGame: Boolean(p.redeemFreeGame),
      };
    };

    // ACTION 1: START GAME
    if (body.action === "start") {
      if (!body.tableId || !body.player1 || !body.player2) {
        return NextResponse.json({ error: "Select table and both players to start." }, { status: 400 });
      }
      const table = db
        .prepare("SELECT * FROM pool_tables WHERE id = ?")
        .get(body.tableId) as { id: string; branch_id: string; table_number: number } | undefined;
      if (!table) {
        return NextResponse.json({ error: "Table not found" }, { status: 404 });
      }
      const existingLive = db
        .prepare("SELECT id FROM games WHERE table_id = ? AND status = 'in_progress'")
        .get(table.id);
      if (existingLive) {
        return NextResponse.json(
          { error: "This table already has a game in progress. Complete it first." },
          { status: 409 }
        );
      }

      const p1 = resolvePlayer(body.player1, "Walk-in Player 1");
      const p2 = resolvePlayer(body.player2, "Walk-in Player 2");
      if (p1.userId && p2.userId && p1.userId === p2.userId) {
        return NextResponse.json({ error: "Player 1 and Player 2 cannot be the same member." }, { status: 400 });
      }

      const gameId = newId("game");
      const idemKey = body.idempotencyKey || newId("idem");

      db.transaction(() => {
        db.prepare(
          `INSERT INTO games
           (id, branch_id, table_id, idempotency_key, status,
            player1_type, player1_user_id, player1_name,
            player2_type, player2_user_id, player2_name,
            recorded_by)
           VALUES (?, ?, ?, ?, 'in_progress', ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          gameId,
          table.branch_id,
          table.id,
          idemKey,
          p1.type,
          p1.userId,
          p1.name,
          p2.type,
          p2.userId,
          p2.name,
          staff.id
        );
        db.prepare("UPDATE pool_tables SET status = 'occupied' WHERE id = ?").run(table.id);
      })();

      recordAudit(staff.id, staff.role, "GAME_STARTED", "game", gameId, {
        table_number: table.table_number,
        p1: p1.name,
        p2: p2.name,
      });

      return NextResponse.json({ ok: true, gameId });
    }

    // Helper to settle a game atomically (deduct credits, award loyalty points, record cash)
    const settleAndCompleteGame = (params: {
      gameId: string;
      branchId: string;
      tableId: string;
      p1: ReturnType<typeof resolvePlayer>;
      p2: ReturnType<typeof resolvePlayer>;
      winnerSide: "player1" | "player2" | null;
      cashMethod: "cash" | "mpesa";
      isExistingGame: boolean;
      idempotencyKey: string;
    }) => {
      const s1 = calculatePlayerSettlement(
        {
          type: params.p1.type,
          userId: params.p1.userId,
          hasActiveCredits: params.p1.hasActiveCredits,
          redeemFreeGame: params.p1.redeemFreeGame,
          availablePoints: params.p1.availablePoints,
        },
        walkInPrice,
        pointsPerGame,
        pointsForFreeGame
      );

      const s2 = calculatePlayerSettlement(
        {
          type: params.p2.type,
          userId: params.p2.userId,
          hasActiveCredits: params.p2.hasActiveCredits,
          redeemFreeGame: params.p2.redeemFreeGame,
          availablePoints: params.p2.availablePoints,
        },
        walkInPrice,
        pointsPerGame,
        pointsForFreeGame
      );

      const totalCredits = s1.creditsDeducted + s2.creditsDeducted;
      const totalCash = s1.cashKsh + s2.cashKsh;
      const paymentMethod =
        totalCredits > 0 && totalCash > 0
          ? "mixed"
          : totalCredits > 0
          ? "credits"
          : s1.pointsRedeemed > 0 || s2.pointsRedeemed > 0
          ? "reward_redemption"
          : params.cashMethod;

      const lowCreditNotices: { userId: string; remaining: number }[] = [];

      db.transaction(() => {
        if (params.isExistingGame) {
          db.prepare(
            `UPDATE games
             SET status = 'completed',
                 player1_type = ?, player1_credits_deducted = ?, player1_cash_ksh = ?, player1_points_awarded = ?,
                 player2_type = ?, player2_credits_deducted = ?, player2_cash_ksh = ?, player2_points_awarded = ?,
                 winner_side = ?, payment_method = ?, completed_at = datetime('now')
             WHERE id = ?`
          ).run(
            s1.effectiveType,
            s1.creditsDeducted,
            s1.cashKsh,
            s1.pointsAwarded,
            s2.effectiveType,
            s2.creditsDeducted,
            s2.cashKsh,
            s2.pointsAwarded,
            params.winnerSide,
            paymentMethod,
            params.gameId
          );
        } else {
          db.prepare(
            `INSERT INTO games
             (id, branch_id, table_id, idempotency_key, status,
              player1_type, player1_user_id, player1_name, player1_credits_deducted, player1_cash_ksh, player1_points_awarded,
              player2_type, player2_user_id, player2_name, player2_credits_deducted, player2_cash_ksh, player2_points_awarded,
              winner_side, payment_method, recorded_by, completed_at)
             VALUES (?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
          ).run(
            params.gameId,
            params.branchId,
            params.tableId,
            params.idempotencyKey,
            s1.effectiveType,
            params.p1.userId,
            params.p1.name,
            s1.creditsDeducted,
            s1.cashKsh,
            s1.pointsAwarded,
            s2.effectiveType,
            params.p2.userId,
            params.p2.name,
            s2.creditsDeducted,
            s2.cashKsh,
            s2.pointsAwarded,
            params.winnerSide,
            paymentMethod,
            staff.id
          );
        }

        // Deduct credits & award/redeem points for each player
        const applyPlayerLedger = (
          player: ReturnType<typeof resolvePlayer>,
          settlement: ReturnType<typeof calculatePlayerSettlement>
        ) => {
          if (settlement.creditsDeducted > 0 && player.membershipId) {
            db.prepare(
              `UPDATE memberships
               SET credits_remaining = MAX(0, credits_remaining - ?)
               WHERE id = ?`
            ).run(settlement.creditsDeducted, player.membershipId);

            const rem = (
              db
                .prepare("SELECT credits_remaining FROM memberships WHERE id = ?")
                .get(player.membershipId) as { credits_remaining: number }
            ).credits_remaining;
            if (player.userId && rem <= 15) {
              lowCreditNotices.push({ userId: player.userId, remaining: rem });
            }
          }

          if (player.userId && settlement.pointsRedeemed > 0) {
            const currentBal = getUserLoyaltySummary(player.userId).balance;
            const nextBal = currentBal - settlement.pointsRedeemed;
            db.prepare(
              `INSERT INTO loyalty_transactions (id, user_id, game_id, type, points, balance_after, description, created_by)
               VALUES (?, ?, ?, 'redeemed', ?, ?, ?, ?)`
            ).run(
              newId("loy"),
              player.userId,
              params.gameId,
              -settlement.pointsRedeemed,
              nextBal,
              `Redeemed ${settlement.pointsRedeemed} points for 1 Free Game (KSh ${walkInPrice})`,
              staff.id
            );
          }

          if (player.userId && settlement.pointsAwarded > 0) {
            const currentBal = getUserLoyaltySummary(player.userId).balance;
            const nextBal = currentBal + settlement.pointsAwarded;
            db.prepare(
              `INSERT INTO loyalty_transactions (id, user_id, game_id, type, points, balance_after, description, created_by)
               VALUES (?, ?, ?, 'earned', ?, ?, ?, ?)`
            ).run(
              newId("loy"),
              player.userId,
              params.gameId,
              settlement.pointsAwarded,
              nextBal,
              `Earned +${settlement.pointsAwarded} pt for verified completed game`,
              staff.id
            );
          }
        };

        applyPlayerLedger(params.p1, s1);
        applyPlayerLedger(params.p2, s2);

        // Record walk-in / free-member cash revenue cleanly separated from subscriptions!
        if (totalCash > 0) {
          db.prepare(
            `INSERT INTO mpesa_payments
             (id, user_id, branch_id, phone_number, amount_ksh, checkout_request_id, status, payment_method, payment_type, environment, result_desc, completed_at)
             VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, 'walk_in_game', 'production', ?, datetime('now'))`
          ).run(
            newId("pay"),
            params.p1.userId || params.p2.userId || null,
            params.branchId,
            "WALK-IN",
            totalCash,
            `GAME_${params.gameId}`,
            params.cashMethod,
            `Game fee: ${params.p1.name} vs ${params.p2.name} (KSh ${totalCash})`
          );
        }

        // Release pool table back to available
        db.prepare("UPDATE pool_tables SET status = 'available' WHERE id = ?").run(
          params.tableId
        );
      })();

      for (const notice of lowCreditNotices) {
        recordNotification(
          notice.userId,
          "low_credits",
          `Low Game Credits Alert — ${notice.remaining} Remaining`,
          `You have ${notice.remaining} game credits left on your active Framaks Arena membership. Renew via M-Pesa anytime from your Member Dashboard.`
        );
      }

      recordAudit(staff.id, staff.role, "GAME_COMPLETED", "game", params.gameId, {
        credits_deducted: totalCredits,
        cash_ksh: totalCash,
        points_awarded: s1.pointsAwarded + s2.pointsAwarded,
        p1: params.p1.name,
        p2: params.p2.name,
      });

      return {
        gameId: params.gameId,
        player1: { name: params.p1.name, ...s1 },
        player2: { name: params.p2.name, ...s2 },
        totalCreditsDeducted: totalCredits,
        totalCashKsh: totalCash,
        totalPointsAwarded: s1.pointsAwarded + s2.pointsAwarded,
      };
    };

    // ACTION 2: COMPLETE AN IN-PROGRESS GAME
    if (body.action === "complete") {
      if (!body.gameId) {
        return NextResponse.json({ error: "gameId required" }, { status: 400 });
      }
      const existingGame = db
        .prepare("SELECT * FROM games WHERE id = ?")
        .get(body.gameId) as
        | {
            id: string;
            branch_id: string;
            table_id: string;
            idempotency_key: string;
            status: string;
            player1_type: PlayerType;
            player1_user_id: string | null;
            player1_name: string;
            player2_type: PlayerType;
            player2_user_id: string | null;
            player2_name: string;
          }
        | undefined;

      if (!existingGame) {
        return NextResponse.json({ error: "Game not found" }, { status: 404 });
      }
      if (existingGame.status === "completed") {
        return NextResponse.json(
          { error: "Duplicate completion prevented: this game is already completed." },
          { status: 409 }
        );
      }

      const p1 = resolvePlayer(
        {
          type: existingGame.player1_type,
          userId: existingGame.player1_user_id,
          name: existingGame.player1_name,
          redeemFreeGame: body.player1?.redeemFreeGame,
        },
        existingGame.player1_name
      );
      const p2 = resolvePlayer(
        {
          type: existingGame.player2_type,
          userId: existingGame.player2_user_id,
          name: existingGame.player2_name,
          redeemFreeGame: body.player2?.redeemFreeGame,
        },
        existingGame.player2_name
      );

      const summary = settleAndCompleteGame({
        gameId: existingGame.id,
        branchId: existingGame.branch_id,
        tableId: existingGame.table_id,
        p1,
        p2,
        winnerSide: body.winnerSide ?? null,
        cashMethod: body.cashPaymentMethod || "cash",
        isExistingGame: true,
        idempotencyKey: existingGame.idempotency_key,
      });

      return NextResponse.json({ ok: true, summary });
    }

    // ACTION 3: QUICK COMPLETE (record & settle a completed game in one step)
    if (body.action === "quick_complete") {
      if (!body.tableId || !body.player1 || !body.player2) {
        return NextResponse.json({ error: "Select table and both players" }, { status: 400 });
      }
      const idemKey = body.idempotencyKey || newId("idem");
      const duplicate = db
        .prepare("SELECT id FROM games WHERE idempotency_key = ?")
        .get(idemKey);
      if (duplicate) {
        return NextResponse.json(
          { error: "Duplicate game entry prevented." },
          { status: 409 }
        );
      }

      const table = db
        .prepare("SELECT * FROM pool_tables WHERE id = ?")
        .get(body.tableId) as { id: string; branch_id: string } | undefined;
      if (!table) {
        return NextResponse.json({ error: "Table not found" }, { status: 404 });
      }

      const p1 = resolvePlayer(body.player1, "Walk-in Player 1");
      const p2 = resolvePlayer(body.player2, "Walk-in Player 2");
      if (p1.userId && p2.userId && p1.userId === p2.userId) {
        return NextResponse.json({ error: "Select two different players." }, { status: 400 });
      }

      const summary = settleAndCompleteGame({
        gameId: newId("game"),
        branchId: table.branch_id,
        tableId: table.id,
        p1,
        p2,
        winnerSide: body.winnerSide ?? null,
        cashMethod: body.cashPaymentMethod || "cash",
        isExistingGame: false,
        idempotencyKey: idemKey,
      });

      return NextResponse.json({ ok: true, summary });
    }

    return NextResponse.json({ error: "Unsupported game action" }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to record game";
    const status = msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
