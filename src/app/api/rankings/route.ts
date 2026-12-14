import { NextResponse } from "next/server";
import { getDb, getUserActiveMembership, getUserLoyaltySummary } from "@/lib/db";
import { getPlayerRankings } from "@/lib/rankings";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const periodParam = searchParams.get("period");
  const period: "overall" | "monthly" | "weekly" =
    periodParam === "monthly" || periodParam === "weekly" ? periodParam : "overall";
  const playerId = searchParams.get("playerId");

  const overall = getPlayerRankings("overall");
  const monthly = getPlayerRankings("monthly");
  const weekly = getPlayerRankings("weekly");
  const activeList = period === "monthly" ? monthly : period === "weekly" ? weekly : overall;

  const playerOfTheMonth = monthly[0] || overall[0] || null;
  const topThree = overall.slice(0, 3);

  const db = getDb();
  let selectedProfile = null;

  if (playerId) {
    const u = db
      .prepare(
        `SELECT id, member_code, full_name, nickname, bio, created_at
         FROM users WHERE id = ? AND role = 'member'`
      )
      .get(playerId) as
      | {
          id: string;
          member_code: string;
          full_name: string;
          nickname: string | null;
          bio: string | null;
          created_at: string;
        }
      | undefined;

    if (u) {
      const rankRow = overall.find((r) => r.userId === u.id) || null;
      const matchHistory = db
        .prepare(
          `SELECT m.*, c.name as competition_name,
                  p1.full_name as player1_name, p2.full_name as player2_name,
                  w.full_name as winner_name
           FROM competition_matches m
           JOIN competitions c ON c.id = m.competition_id
           LEFT JOIN users p1 ON p1.id = m.player1_id
           LEFT JOIN users p2 ON p2.id = m.player2_id
           LEFT JOIN users w ON w.id = m.winner_id
           WHERE (m.player1_id = ? OR m.player2_id = ?) AND m.status = 'completed'
           ORDER BY datetime(m.confirmed_at) DESC
           LIMIT 20`
        )
        .all(u.id, u.id);

      selectedProfile = {
        ...u,
        membership: getUserActiveMembership(u.id),
        loyalty: getUserLoyaltySummary(u.id),
        ranking: rankRow,
        matchHistory,
      };
    }
  }

  return NextResponse.json({
    period,
    rankings: activeList,
    overall,
    monthly,
    weekly,
    playerOfTheMonth,
    topThree,
    selectedProfile,
  });
}
