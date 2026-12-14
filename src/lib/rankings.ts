import { getDb, getUserActiveMembership } from "./db";

export interface RankedPlayer {
  rank: number;
  userId: string;
  memberCode: string;
  fullName: string;
  nickname: string | null;
  tier: string;
  tierName: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  winPercentage: number;
  racksWon: number;
  racksLost: number;
  rankingPoints: number;
  titles: number;
}

/**
 * Computes official player rankings strictly from VERIFIED competition match results
 * (Section 10: "Rankings should be based on verified competition results, not simply the number of games played.")
 * Period can be 'overall' | 'monthly' | 'weekly'.
 */
export function getPlayerRankings(period: "overall" | "monthly" | "weekly" = "overall"): RankedPlayer[] {
  const db = getDb();

  let dateFilter = "";
  if (period === "monthly") {
    dateFilter = "AND datetime(m.confirmed_at) >= datetime('now', '-30 days')";
  } else if (period === "weekly") {
    dateFilter = "AND datetime(m.confirmed_at) >= datetime('now', '-7 days')";
  }

  const members = db
    .prepare(
      `SELECT id, member_code, full_name, nickname
       FROM users
       WHERE role = 'member' AND status = 'active'`
    )
    .all() as { id: string; member_code: string; full_name: string; nickname: string | null }[];

  const matches = db
    .prepare(
      `SELECT player1_id, player2_id, player1_score, player2_score, winner_id
       FROM competition_matches m
       WHERE m.status = 'completed' AND m.winner_id IS NOT NULL ${dateFilter}`
    )
    .all() as {
    player1_id: string | null;
    player2_id: string | null;
    player1_score: number;
    player2_score: number;
    winner_id: string | null;
  }[];

  const titlesRows = db
    .prepare(
      `SELECT champion_user_id, COUNT(*) as titles
       FROM competitions
       WHERE status = 'completed' AND champion_user_id IS NOT NULL
       GROUP BY champion_user_id`
    )
    .all() as { champion_user_id: string; titles: number }[];
  const titleMap = new Map(titlesRows.map((r) => [r.champion_user_id, r.titles]));

  const statsMap = new Map<
    string,
    { played: number; wins: number; losses: number; racksWon: number; racksLost: number }
  >();

  for (const m of members) {
    statsMap.set(m.id, { played: 0, wins: 0, losses: 0, racksWon: 0, racksLost: 0 });
  }

  for (const match of matches) {
    if (match.player1_id && statsMap.has(match.player1_id)) {
      const s = statsMap.get(match.player1_id)!;
      s.played += 1;
      s.racksWon += match.player1_score;
      s.racksLost += match.player2_score;
      if (match.winner_id === match.player1_id) s.wins += 1;
      else s.losses += 1;
    }
    if (match.player2_id && statsMap.has(match.player2_id)) {
      const s = statsMap.get(match.player2_id)!;
      s.played += 1;
      s.racksWon += match.player2_score;
      s.racksLost += match.player1_score;
      if (match.winner_id === match.player2_id) s.wins += 1;
      else s.losses += 1;
    }
  }

  const list: RankedPlayer[] = members.map((member) => {
    const s = statsMap.get(member.id)!;
    const winPct = s.played > 0 ? Math.round((s.wins / s.played) * 1000) / 10 : 0;
    const titles = titleMap.get(member.id) || 0;
    const activeMem = getUserActiveMembership(member.id);
    // Ranking points: 100 per verified win + 10 per rack diff + 250 per championship title
    const rankingPoints =
      s.wins * 100 + Math.max(0, s.racksWon - s.racksLost) * 10 + titles * 250;

    return {
      rank: 0,
      userId: member.id,
      memberCode: member.member_code,
      fullName: member.full_name,
      nickname: member.nickname,
      tier: activeMem.package_id,
      tierName: activeMem.package_name,
      matchesPlayed: s.played,
      wins: s.wins,
      losses: s.losses,
      winPercentage: winPct,
      racksWon: s.racksWon,
      racksLost: s.racksLost,
      rankingPoints,
      titles,
    };
  });

  list.sort((a, b) => {
    if (b.rankingPoints !== a.rankingPoints) return b.rankingPoints - a.rankingPoints;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.winPercentage !== a.winPercentage) return b.winPercentage - a.winPercentage;
    return b.racksWon - b.racksLost - (a.racksWon - a.racksLost);
  });

  return list.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

export interface LeagueStanding {
  position: number;
  userId: string;
  fullName: string;
  nickname: string | null;
  tier: string;
  played: number;
  won: number;
  lost: number;
  racksFor: number;
  racksAgainst: number;
  rackDiff: number;
  leaguePoints: number;
}

export function getLeagueStandings(competitionId: string): LeagueStanding[] {
  const db = getDb();
  const regs = db
    .prepare(
      `SELECT u.id as userId, u.full_name as fullName, u.nickname, r.priority_tier as tier
       FROM competition_registrations r
       JOIN users u ON u.id = r.user_id
       WHERE r.competition_id = ?`
    )
    .all(competitionId) as { userId: string; fullName: string; nickname: string | null; tier: string }[];

  const matches = db
    .prepare(
      `SELECT player1_id, player2_id, player1_score, player2_score, winner_id
       FROM competition_matches
       WHERE competition_id = ? AND status = 'completed'`
    )
    .all(competitionId) as {
    player1_id: string | null;
    player2_id: string | null;
    player1_score: number;
    player2_score: number;
    winner_id: string | null;
  }[];

  const map = new Map<string, LeagueStanding>();
  for (const r of regs) {
    map.set(r.userId, {
      position: 0,
      userId: r.userId,
      fullName: r.fullName,
      nickname: r.nickname,
      tier: r.tier,
      played: 0,
      won: 0,
      lost: 0,
      racksFor: 0,
      racksAgainst: 0,
      rackDiff: 0,
      leaguePoints: 0,
    });
  }

  for (const m of matches) {
    if (m.player1_id && map.has(m.player1_id)) {
      const s = map.get(m.player1_id)!;
      s.played += 1;
      s.racksFor += m.player1_score;
      s.racksAgainst += m.player2_score;
      if (m.winner_id === m.player1_id) {
        s.won += 1;
        s.leaguePoints += 3;
      } else {
        s.lost += 1;
      }
      s.rackDiff = s.racksFor - s.racksAgainst;
    }
    if (m.player2_id && map.has(m.player2_id)) {
      const s = map.get(m.player2_id)!;
      s.played += 1;
      s.racksFor += m.player2_score;
      s.racksAgainst += m.player1_score;
      if (m.winner_id === m.player2_id) {
        s.won += 1;
        s.leaguePoints += 3;
      } else {
        s.lost += 1;
      }
      s.rackDiff = s.racksFor - s.racksAgainst;
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (b.leaguePoints !== a.leaguePoints) return b.leaguePoints - a.leaguePoints;
      if (b.rackDiff !== a.rackDiff) return b.rackDiff - a.rackDiff;
      return b.racksFor - a.racksFor;
    })
    .map((row, idx) => ({ ...row, position: idx + 1 }));
}
