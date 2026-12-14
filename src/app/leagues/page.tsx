"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, CheckCircle2, Loader2, Trophy, Users } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

interface Standing {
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

interface Match {
  id: string;
  round_name: string;
  table_number: number | null;
  player1_id: string | null;
  player2_id: string | null;
  player1_name: string | null;
  player2_name: string | null;
  player1_score: number;
  player2_score: number;
  winner_id: string | null;
  status: string;
}

interface League {
  id: string;
  name: string;
  status: string;
  start_date: string;
  end_date: string | null;
  max_players: number;
  registeredCount: number;
  isRegistered: boolean;
  prize_description: string;
  description: string;
  standings: Standing[];
  matches: Match[];
}

export default function LeaguesPage() {
  const { user } = useAuth();
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>("");
  const [scores, setScores] = useState<Record<string, { p1: string; p2: string }>>({});

  const isStaff =
    user && ["super_admin", "pool_attendant", "tournament_manager"].includes(user.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/competitions?type=league", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setLeagues(data.competitions || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRegister = async (competitionId: string) => {
    setBusyId(competitionId);
    setFeedback("");
    try {
      const res = await fetch("/api/competitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "register", competitionId }),
      });
      const data = await res.json();
      setFeedback(res.ok ? "Entered the Framaks Premier League (Free Entry)!" : data.error);
      if (res.ok) load();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirm = async (matchId: string) => {
    const sc = scores[matchId] || { p1: "5", p2: "3" };
    setBusyId(matchId);
    try {
      const res = await fetch("/api/competitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "record_result",
          matchId,
          player1Score: Number(sc.p1),
          player2Score: Number(sc.p2),
        }),
      });
      if (res.ok) {
        setFeedback("League fixture confirmed — standings & official rankings updated!");
        load();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Framaks Premier Pool Leagues
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Fixtures, Standings &amp; Official Results
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#a4aab8]">
            Structured round-robin season play across Tables 1–3. Win = 3 league points,
            with rack difference as tiebreaker. Every verified league win powers your
            Framaks Arena Player Ranking.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        {feedback && (
          <div className="mb-6 rounded-xl border border-[#4ade80]/30 bg-[#14261a] px-4 py-3 text-sm text-[#dcfce7]">
            {feedback}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-[#9ca2b2]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#d4af37]" />
            Loading league tables...
          </div>
        ) : (
          <div className="space-y-10">
            {leagues.map((lg) => (
              <div key={lg.id} className="space-y-6">
                <div className="surface-card rounded-2xl p-6 sm:p-8">
                  <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-center">
                    <div>
                      <span className="rounded bg-[#d4af37] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#09090b] uppercase">
                        {lg.status.replace("_", " ")} • Free Entry
                      </span>
                      <h2 className="font-display mt-2.5 text-3xl font-bold text-white uppercase">
                        {lg.name}
                      </h2>
                      <p className="mt-1 text-sm text-[#a6acb9]">{lg.description}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-[#9197a6]">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#d4af37]" />
                          {lg.start_date} – {lg.end_date}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-[#d4af37]" />
                          {lg.registeredCount} / {lg.max_players} Competitors
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[#e7c866]">
                          <Trophy className="h-3.5 w-3.5" />
                          {lg.prize_description}
                        </span>
                      </div>
                    </div>

                    <div>
                      {user ? (
                        lg.isRegistered ? (
                          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#4ade80]/30 bg-[#14261a] px-4 py-2.5 text-xs font-bold text-[#4ade80]">
                            <CheckCircle2 className="h-4 w-4" />
                            In Season Roster
                          </span>
                        ) : (
                          <button
                            disabled={busyId === lg.id}
                            onClick={() => handleRegister(lg.id)}
                            className="btn-gold rounded-xl px-5 py-3 text-xs uppercase"
                          >
                            Join League Free
                          </button>
                        )
                      ) : (
                        <Link
                          href="/login"
                          className="btn-gold rounded-xl px-5 py-3 text-xs uppercase"
                        >
                          Sign In to Join
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Standings Table */}
                  <div className="mt-6 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-white/10 text-[11px] tracking-wider text-[#8f96a6] uppercase">
                          <th className="pb-3 pr-3">Pos</th>
                          <th className="pb-3 pr-4">Player</th>
                          <th className="pb-3 pr-3">Tier</th>
                          <th className="pb-3 pr-3 text-center">P</th>
                          <th className="pb-3 pr-3 text-center">W</th>
                          <th className="pb-3 pr-3 text-center">L</th>
                          <th className="pb-3 pr-3 text-center">RF-RA</th>
                          <th className="pb-3 pr-3 text-center">Diff</th>
                          <th className="pb-3 text-right">Pts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {lg.standings.map((row) => (
                          <tr key={row.userId} className="hover:bg-white/[0.02]">
                            <td className="py-3.5 pr-3">
                              <span
                                className={`font-display inline-flex h-7 w-7 items-center justify-center rounded font-bold ${
                                  row.position <= 3
                                    ? "bg-[#d4af37] text-[#09090b]"
                                    : "bg-white/[0.06] text-[#c4c8d4]"
                                }`}
                              >
                                {row.position}
                              </span>
                            </td>
                            <td className="py-3.5 pr-4">
                              <Link
                                href={`/players?player=${row.userId}`}
                                className="font-semibold text-white hover:text-[#e7c866]"
                              >
                                {row.fullName}
                              </Link>
                              {row.nickname && (
                                <span className="ml-2 text-xs text-[#888e9e]">
                                  &ldquo;{row.nickname}&rdquo;
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 pr-3 text-xs font-semibold text-[#d4af37] uppercase">
                              {row.tier}
                            </td>
                            <td className="font-mono-code py-3.5 pr-3 text-center text-[#c6cbd6]">
                              {row.played}
                            </td>
                            <td className="font-mono-code py-3.5 pr-3 text-center font-semibold text-[#4ade80]">
                              {row.won}
                            </td>
                            <td className="font-mono-code py-3.5 pr-3 text-center text-[#949aa9]">
                              {row.lost}
                            </td>
                            <td className="font-mono-code py-3.5 pr-3 text-center text-xs text-[#a4aab8]">
                              {row.racksFor}-{row.racksAgainst}
                            </td>
                            <td className="font-mono-code py-3.5 pr-3 text-center text-xs font-semibold text-white">
                              {row.rackDiff > 0 ? `+${row.rackDiff}` : row.rackDiff}
                            </td>
                            <td className="font-mono-code py-3.5 text-right text-base font-bold text-[#e7c866]">
                              {row.leaguePoints}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Fixtures & Match Results */}
                <div className="surface-card rounded-2xl p-6">
                  <h3 className="font-display text-2xl font-bold text-white uppercase">
                    Season Fixtures &amp; Verified Results
                  </h3>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {lg.matches.map((m) => {
                      const sc = scores[m.id] || { p1: "5", p2: "3" };
                      return (
                        <div
                          key={m.id}
                          className="flex flex-col justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0b0c10] p-4 text-xs"
                        >
                          <div className="flex items-center justify-between text-[10px] tracking-wider text-[#8e94a4] uppercase">
                            <span>
                              {m.round_name}
                              {m.table_number ? ` • Table ${m.table_number}` : ""}
                            </span>
                            <span
                              className={
                                m.status === "completed" ? "text-[#4ade80]" : "text-[#e7c866]"
                              }
                            >
                              {m.status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span
                              className={
                                m.winner_id === m.player1_id
                                  ? "font-bold text-[#e7c866]"
                                  : "text-white"
                              }
                            >
                              {m.player1_name}
                            </span>
                            <span className="font-mono-code rounded bg-white/[0.06] px-2.5 py-0.5 font-bold text-white">
                              {m.status === "completed"
                                ? `${m.player1_score} – ${m.player2_score}`
                                : "vs"}
                            </span>
                            <span
                              className={
                                m.winner_id === m.player2_id
                                  ? "font-bold text-[#e7c866]"
                                  : "text-white"
                              }
                            >
                              {m.player2_name}
                            </span>
                          </div>

                          {isStaff && m.status !== "completed" && (
                            <div className="mt-2 flex items-center gap-2 border-t border-white/[0.07] pt-2.5">
                              <input
                                type="number"
                                min={0}
                                value={sc.p1}
                                onChange={(e) =>
                                  setScores({ ...scores, [m.id]: { ...sc, p1: e.target.value } })
                                }
                                className="input-dark w-14 rounded px-2 py-1 text-center text-xs"
                              />
                              <span>–</span>
                              <input
                                type="number"
                                min={0}
                                value={sc.p2}
                                onChange={(e) =>
                                  setScores({ ...scores, [m.id]: { ...sc, p2: e.target.value } })
                                }
                                className="input-dark w-14 rounded px-2 py-1 text-center text-xs"
                              />
                              <button
                                disabled={busyId === m.id}
                                onClick={() => handleConfirm(m.id)}
                                className="btn-gold ml-auto rounded px-3 py-1 text-[10px] uppercase"
                              >
                                Confirm Result
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
