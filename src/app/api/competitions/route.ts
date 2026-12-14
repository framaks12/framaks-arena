import { NextResponse } from "next/server";
import { getCurrentUser, requireAuth, requireRole } from "@/lib/auth";
import {
  getDb,
  getSetting,
  newId,
  recordAudit,
  recordNotification,
} from "@/lib/db";
import { canStaffConfirmResults, generateFixtures } from "@/lib/rules";
import { getLeagueStandings } from "@/lib/rankings";

export async function GET(req: Request) {
  const db = getDb();
  const user = await getCurrentUser();
  const { searchParams } = new URL(req.url);
  const typeFilter = searchParams.get("type"); // 'tournament' | 'league' | null

  let query = `
    SELECT c.*, u.full_name as champion_name, u.nickname as champion_nickname
    FROM competitions c
    LEFT JOIN users u ON u.id = c.champion_user_id
  `;
  const params: string[] = [];
  if (typeFilter === "tournament" || typeFilter === "league") {
    query += ` WHERE c.type = ?`;
    params.push(typeFilter);
  }
  query += ` ORDER BY CASE c.status WHEN 'in_progress' THEN 1 WHEN 'registration_open' THEN 2 WHEN 'upcoming' THEN 3 ELSE 4 END, c.start_date DESC`;

  const competitions = db.prepare(query).all(...params) as {
    id: string;
    name: string;
    slug: string;
    type: string;
    format: string;
    entry_fee_ksh: number;
    status: string;
    start_date: string;
    end_date: string | null;
    max_players: number;
    prize_description: string;
    description: string;
    champion_user_id: string | null;
    champion_name: string | null;
    champion_nickname: string | null;
  }[];

  const enriched = competitions.map((comp) => {
    const registrations = db
      .prepare(
        `SELECT r.*, u.full_name, u.nickname, u.member_code
         FROM competition_registrations r
         JOIN users u ON u.id = r.user_id
         WHERE r.competition_id = ?
         ORDER BY COALESCE(r.seed, 999) ASC, r.registered_at ASC`
      )
      .all(comp.id) as {
      id: string;
      user_id: string;
      full_name: string;
      nickname: string | null;
      member_code: string;
      priority_tier: string;
      seed: number | null;
      status: string;
    }[];

    const matches = db
      .prepare(
        `SELECT m.*,
                p1.full_name as player1_name, p1.nickname as player1_nickname,
                p2.full_name as player2_name, p2.nickname as player2_nickname,
                w.full_name as winner_name,
                t.table_number
         FROM competition_matches m
         LEFT JOIN users p1 ON p1.id = m.player1_id
         LEFT JOIN users p2 ON p2.id = m.player2_id
         LEFT JOIN users w ON w.id = m.winner_id
         LEFT JOIN pool_tables t ON t.id = m.table_id
         WHERE m.competition_id = ?
         ORDER BY m.round_number ASC, m.match_order ASC`
      )
      .all(comp.id);

    const standings =
      comp.type === "league" || comp.format === "round_robin" || comp.format === "pool_league"
        ? getLeagueStandings(comp.id)
        : [];

    const isRegistered = user
      ? registrations.some((r) => r.user_id === user.id)
      : false;

    return {
      ...comp,
      registeredCount: registrations.length,
      isRegistered,
      registrations,
      matches,
      standings,
    };
  });

  return NextResponse.json({ competitions: enriched });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action: "register" | "create" | "generate_fixtures" | "record_result";
      competitionId?: string;
      userId?: string;
      // create fields
      name?: string;
      type?: "tournament" | "league";
      format?: string;
      startDate?: string;
      endDate?: string;
      maxPlayers?: number;
      prizeDescription?: string;
      description?: string;
      // match result fields
      matchId?: string;
      player1Score?: number;
      player2Score?: number;
    };

    const db = getDb();

    // ACTION 1: REGISTER MEMBER (self or staff-assisted; ALWAYS FREE ENTRY!)
    if (body.action === "register") {
      const actor = await requireAuth();
      if (!body.competitionId) {
        return NextResponse.json({ error: "competitionId required" }, { status: 400 });
      }
      const targetUserId =
        body.userId && ["super_admin", "pool_attendant", "tournament_manager"].includes(actor.role)
          ? body.userId
          : actor.id;

      const comp = db
        .prepare("SELECT * FROM competitions WHERE id = ?")
        .get(body.competitionId) as
        | { id: string; name: string; status: string; max_players: number }
        | undefined;
      if (!comp) {
        return NextResponse.json({ error: "Competition not found" }, { status: 404 });
      }
      if (comp.status === "completed") {
        return NextResponse.json({ error: "This competition has already ended." }, { status: 400 });
      }

      const countRow = db
        .prepare("SELECT COUNT(*) as c FROM competition_registrations WHERE competition_id = ?")
        .get(comp.id) as { c: number };
      if (countRow.c >= comp.max_players) {
        return NextResponse.json({ error: "Competition capacity is full." }, { status: 400 });
      }

      const existing = db
        .prepare(
          "SELECT id FROM competition_registrations WHERE competition_id = ? AND user_id = ?"
        )
        .get(comp.id, targetUserId);
      if (existing) {
        return NextResponse.json({ error: "Player is already registered for this competition." }, { status: 409 });
      }

      const tierRow = db
        .prepare(
          `SELECT package_id FROM memberships WHERE user_id = ? AND status = 'active' ORDER BY expires_at DESC LIMIT 1`
        )
        .get(targetUserId) as { package_id: string } | undefined;
      const tier = tierRow?.package_id || "free";

      db.prepare(
        `INSERT INTO competition_registrations (id, competition_id, user_id, seed, priority_tier, status)
         VALUES (?, ?, ?, ?, ?, 'registered')`
      ).run(newId("reg"), comp.id, targetUserId, countRow.c + 1, tier);

      recordNotification(
        targetUserId,
        "tournament_announcement",
        `Registered for ${comp.name} (Free Entry)`,
        `You are officially entered into ${comp.name} with ${tier.toUpperCase()} seeding priority. Entry is free under Framaks Arena policy. Born to break. Built to win!`
      );

      recordAudit(actor.id, actor.role, "COMPETITION_REGISTERED", "competition", comp.id, {
        player_id: targetUserId,
        tier,
      });

      return NextResponse.json({ ok: true });
    }

    // ACTION 2: CREATE COMPETITION (Super Admin / Tournament Manager)
    if (body.action === "create") {
      const admin = await requireRole(["super_admin", "tournament_manager"]);
      if (!body.name || !body.type || !body.format || !body.startDate) {
        return NextResponse.json({ error: "Fill in all required competition details." }, { status: 400 });
      }
      const id = newId("comp");
      const slug =
        body.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "") +
        "-" +
        Math.random().toString(36).slice(2, 5);

      db.prepare(
        `INSERT INTO competitions
         (id, branch_id, name, slug, type, format, entry_fee_ksh, status, start_date, end_date, max_players, prize_description, description, created_by)
         VALUES (?, 'branch-nairobi-flagship', ?, ?, ?, ?, 0, 'registration_open', ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        body.name.trim(),
        slug,
        body.type,
        body.format,
        body.startDate,
        body.endDate || body.startDate,
        Number(body.maxPlayers || 16),
        body.prizeDescription?.trim() || "Club Championship Trophy & Recognition",
        body.description?.trim() || "Official Framaks Arena free-entry competition.",
        admin.id
      );

      recordAudit(admin.id, admin.role, "COMPETITION_CREATED", "competition", id, {
        name: body.name,
        format: body.format,
      });

      return NextResponse.json({ ok: true, competitionId: id });
    }

    // ACTION 3: AUTO-GENERATE FIXTURES / BRACKETS
    if (body.action === "generate_fixtures") {
      const admin = await requireRole(["super_admin", "tournament_manager", "pool_attendant"]);
      if (!body.competitionId) {
        return NextResponse.json({ error: "competitionId required" }, { status: 400 });
      }

      const comp = db
        .prepare("SELECT * FROM competitions WHERE id = ?")
        .get(body.competitionId) as { id: string; format: string; name: string } | undefined;
      if (!comp) {
        return NextResponse.json({ error: "Competition not found" }, { status: 404 });
      }

      const regs = db
        .prepare(
          `SELECT user_id FROM competition_registrations
           WHERE competition_id = ?
           ORDER BY CASE priority_tier WHEN 'gold' THEN 1 WHEN 'silver' THEN 2 WHEN 'bronze' THEN 3 ELSE 4 END, registered_at ASC`
        )
        .all(comp.id) as { user_id: string }[];

      if (regs.length < 2) {
        return NextResponse.json(
          { error: "At least 2 registered players are required to generate fixtures." },
          { status: 400 }
        );
      }

      const fixtures = generateFixtures(
        comp.format,
        regs.map((r) => r.user_id)
      );

      const tables = ["table-1", "table-2", "table-3"];

      db.transaction(() => {
        db.prepare("DELETE FROM competition_matches WHERE competition_id = ?").run(comp.id);
        const ins = db.prepare(
          `INSERT INTO competition_matches
           (id, competition_id, round_number, round_name, match_order, table_id, player1_id, player2_id, winner_id, status, scheduled_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+1 day'))`
        );
        fixtures.forEach((f, idx) => {
          ins.run(
            newId("match"),
            comp.id,
            f.roundNumber,
            f.roundName,
            f.matchOrder,
            tables[idx % tables.length],
            f.player1Id,
            f.player2Id,
            f.winnerId,
            f.status
          );
        });
        db.prepare("UPDATE competitions SET status = 'in_progress' WHERE id = ?").run(comp.id);
      })();

      recordAudit(admin.id, admin.role, "FIXTURES_GENERATED", "competition", comp.id, {
        count: fixtures.length,
      });

      return NextResponse.json({ ok: true, fixturesCount: fixtures.length });
    }

    // ACTION 4: CONFIRM VERIFIED MATCH RESULT & ADVANCE BRACKET
    if (body.action === "record_result") {
      const staff = await requireAuth();
      const allowedRoles = getSetting("match_confirmation_roles", "super_admin,pool_attendant");
      if (!canStaffConfirmResults(staff.role, allowedRoles)) {
        return NextResponse.json(
          { error: "You are not authorized to confirm official competition match results." },
          { status: 403 }
        );
      }

      if (
        !body.matchId ||
        body.player1Score === undefined ||
        body.player2Score === undefined
      ) {
        return NextResponse.json({ error: "Provide matchId and both player scores." }, { status: 400 });
      }
      if (body.player1Score === body.player2Score) {
        return NextResponse.json(
          { error: "Pool competition matches must have a clear winner (no draws)." },
          { status: 400 }
        );
      }

      const match = db
        .prepare("SELECT * FROM competition_matches WHERE id = ?")
        .get(body.matchId) as
        | {
            id: string;
            competition_id: string;
            round_number: number;
            round_name: string;
            match_order: number;
            player1_id: string | null;
            player2_id: string | null;
          }
        | undefined;

      if (!match || !match.player1_id || !match.player2_id) {
        return NextResponse.json({ error: "Match players are not yet finalized." }, { status: 400 });
      }

      const winnerId =
        body.player1Score > body.player2Score ? match.player1_id : match.player2_id;
      const loserId = winnerId === match.player1_id ? match.player2_id : match.player1_id;

      const comp = db
        .prepare("SELECT * FROM competitions WHERE id = ?")
        .get(match.competition_id) as { id: string; name: string; type: string; format: string };

      db.transaction(() => {
        db.prepare(
          `UPDATE competition_matches
           SET player1_score = ?, player2_score = ?, winner_id = ?, status = 'completed',
               confirmed_by = ?, confirmed_at = datetime('now')
           WHERE id = ?`
        ).run(body.player1Score, body.player2Score, winnerId, staff.id, match.id);

        // If knockout tournament, advance winner into next round bracket slot!
        if (comp.type === "tournament" && comp.format !== "round_robin") {
          const nextOrder = Math.ceil(match.match_order / 2);
          const nextMatch = db
            .prepare(
              `SELECT id FROM competition_matches
               WHERE competition_id = ? AND round_number = ? AND match_order = ?`
            )
            .get(match.competition_id, match.round_number + 1, nextOrder) as
            | { id: string }
            | undefined;

          if (nextMatch) {
            const slotCol = match.match_order % 2 === 1 ? "player1_id" : "player2_id";
            db.prepare(`UPDATE competition_matches SET ${slotCol} = ? WHERE id = ?`).run(
              winnerId,
              nextMatch.id
            );
          } else if (match.round_name === "Final") {
            // Crowning the champion!
            db.prepare(
              `UPDATE competitions SET status = 'completed', champion_user_id = ? WHERE id = ?`
            ).run(winnerId, comp.id);
            db.prepare(
              `UPDATE competition_registrations SET status = 'champion' WHERE competition_id = ? AND user_id = ?`
            ).run(comp.id, winnerId);
          }

          db.prepare(
            `UPDATE competition_registrations SET status = 'eliminated' WHERE competition_id = ? AND user_id = ?`
          ).run(comp.id, loserId);
        }
      })();

      recordNotification(
        winnerId,
        "match_result",
        `Match Result Verified — ${comp.name}`,
        `Your official match victory (${body.player1Score}–${body.player2Score}) in ${comp.name} has been confirmed and applied to your Framaks Arena Player Ranking.`
      );

      recordAudit(staff.id, staff.role, "MATCH_RESULT_CONFIRMED", "competition_match", match.id, {
        competition: comp.name,
        winnerId,
        score: `${body.player1Score}-${body.player2Score}`,
      });

      return NextResponse.json({ ok: true, winnerId });
    }

    return NextResponse.json({ error: "Invalid competition action" }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Competition action failed";
    const status = msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
