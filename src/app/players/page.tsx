"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Award, Crown, Loader2, Medal, Trophy, X } from "lucide-react";

interface RankedPlayer {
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

interface PlayerProfile {
  id: string;
  member_code: string;
  full_name: string;
  nickname: string | null;
  bio: string | null;
  membership: { package_name: string; package_id: string };
  loyalty: { balance: number; total_earned: number };
  ranking: RankedPlayer | null;
  matchHistory: {
    id: string;
    competition_name: string;
    round_name: string;
    player1_name: string;
    player2_name: string;
    player1_score: number;
    player2_score: number;
    winner_id: string;
    confirmed_at: string;
  }[];
}

function PlayersContent() {
  const searchParams = useSearchParams();
  const initialPlayer = searchParams.get("player");

  const [period, setPeriod] = useState<"overall" | "monthly" | "weekly">("overall");
  const [rankings, setRankings] = useState<RankedPlayer[]>([]);
  const [topThree, setTopThree] = useState<RankedPlayer[]>([]);
  const [potm, setPotm] = useState<RankedPlayer | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<PlayerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadRankings = useCallback(
    async (p: "overall" | "monthly" | "weekly", playerId?: string | null) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ period: p });
        if (playerId) qs.set("playerId", playerId);
        const res = await fetch(`/api/rankings?${qs.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setRankings(data.rankings || []);
          setTopThree(data.topThree || []);
          setPotm(data.playerOfTheMonth || null);
          if (playerId) {
            setSelectedProfile(data.selectedProfile || null);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadRankings(period, initialPlayer);
  }, [period, initialPlayer, loadRankings]);

  const openProfile = (userId: string) => {
    loadRankings(period, userId);
  };

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Verified Competitive Standings
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Player Profiles &amp; Official Rankings
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#a4aab8]">
            Official Framaks Arena rankings are earned strictly through verified tournament
            and league match results — rewarding win rate, rack differential, and championship
            titles rather than casual game volume.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        {/* Player of the Month + Top 3 Recognition */}
        <div className="grid gap-6 lg:grid-cols-12">
          {potm && (
            <div className="surface-card rounded-2xl border-[#d4af37]/50 bg-[#15140e] p-6 sm:p-7 lg:col-span-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.2em] text-[#e7c866] uppercase">
                  <Crown className="h-4 w-4" />
                  Player of the Month
                </span>
                <span className="font-mono-code text-xs text-[#a4aab8]">
                  {potm.memberCode}
                </span>
              </div>
              <h2 className="font-display mt-3 text-4xl font-bold text-white uppercase">
                {potm.fullName}
              </h2>
              {potm.nickname && (
                <p className="text-sm font-semibold text-[#d4af37]">
                  &ldquo;{potm.nickname}&rdquo; • {potm.tierName}
                </p>
              )}
              <div className="mt-6 grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-black/35 p-3">
                  <div className="text-[10px] tracking-wider text-[#9197a6] uppercase">
                    Record
                  </div>
                  <div className="font-display mt-0.5 text-2xl font-bold text-white">
                    {potm.wins}W-{potm.losses}L
                  </div>
                </div>
                <div className="rounded-xl bg-black/35 p-3">
                  <div className="text-[10px] tracking-wider text-[#9197a6] uppercase">
                    Win Rate
                  </div>
                  <div className="font-display mt-0.5 text-2xl font-bold text-[#4ade80]">
                    {potm.winPercentage}%
                  </div>
                </div>
                <div className="rounded-xl bg-black/35 p-3">
                  <div className="text-[10px] tracking-wider text-[#9197a6] uppercase">
                    Points
                  </div>
                  <div className="font-display mt-0.5 text-2xl font-bold text-[#e7c866]">
                    {potm.rankingPoints}
                  </div>
                </div>
              </div>
              <button
                onClick={() => openProfile(potm.userId)}
                className="btn-gold mt-5 w-full rounded-xl py-3 text-xs uppercase"
              >
                Inspect Match Profile
              </button>
            </div>
          )}

          {/* Top 3 Podium */}
          <div className="surface-card rounded-2xl p-6 sm:p-7 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold tracking-[0.2em] text-[#d4af37] uppercase">
                  Club Podium Recognition
                </p>
                <h2 className="font-display mt-1 text-3xl font-bold text-white uppercase">
                  Top 3 Ranked Players
                </h2>
              </div>
              <Medal className="h-6 w-6 text-[#d4af37]" />
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {topThree.map((p) => (
                <button
                  key={p.userId}
                  onClick={() => openProfile(p.userId)}
                  className="rounded-xl border border-white/[0.08] bg-[#0c0d11] p-4 text-left transition hover:border-[#d4af37]/50"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-display inline-flex h-8 w-8 items-center justify-center rounded-lg text-lg font-bold ${
                        p.rank === 1
                          ? "bg-[#d4af37] text-[#09090b]"
                          : p.rank === 2
                          ? "bg-[#c0c8d2] text-[#09090b]"
                          : "bg-[#cd7f32] text-[#09090b]"
                      }`}
                    >
                      #{p.rank}
                    </span>
                    <span className="text-[10px] font-bold text-[#d4af37] uppercase">
                      {p.tier}
                    </span>
                  </div>
                  <div className="mt-3 font-semibold text-white">{p.fullName}</div>
                  <div className="text-xs text-[#8f96a6]">
                    {p.wins}W–{p.losses}L • {p.winPercentage}%
                  </div>
                  <div className="font-mono-code mt-2 text-sm font-bold text-[#e7c866]">
                    {p.rankingPoints} pts
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Period Tabs & Leaderboard Table */}
        <div className="surface-card mt-8 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-3xl font-bold text-white uppercase">
                Official Arena Leaderboard
              </h2>
              <p className="text-xs text-[#8f96a6]">
                Click any player to inspect their full profile, stats, and verified match history.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/10 bg-[#0b0c10] p-1">
              {(["overall", "monthly", "weekly"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setPeriod(tab)}
                  className={`rounded-lg px-4 py-2 text-xs font-bold tracking-wider uppercase transition ${
                    period === tab
                      ? "bg-[#d4af37] text-[#09090b]"
                      : "text-[#9ca2b2] hover:text-white"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16 text-sm text-[#9ca2b2]">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#d4af37]" />
              Calculating verified standings...
            </div>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] tracking-wider text-[#8f96a6] uppercase">
                    <th className="pb-3 pr-3">Rank</th>
                    <th className="pb-3 pr-4">Player</th>
                    <th className="pb-3 pr-3">Membership</th>
                    <th className="pb-3 pr-3 text-center">Matches</th>
                    <th className="pb-3 pr-3 text-center">W – L</th>
                    <th className="pb-3 pr-3 text-center">Win %</th>
                    <th className="pb-3 pr-3 text-center">Titles</th>
                    <th className="pb-3 text-right">Rating Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {rankings.map((p) => (
                    <tr
                      key={p.userId}
                      onClick={() => openProfile(p.userId)}
                      className="cursor-pointer transition hover:bg-white/[0.03]"
                    >
                      <td className="font-display py-3.5 pr-3 text-lg font-bold text-[#e7c866]">
                        #{p.rank}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-white">{p.fullName}</div>
                        <div className="text-xs text-[#888e9e]">
                          {p.nickname ? `"${p.nickname}" • ` : ""}
                          {p.memberCode}
                        </div>
                      </td>
                      <td className="py-3.5 pr-3">
                        <span className="rounded bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-bold text-[#d4af37] uppercase">
                          {p.tierName}
                        </span>
                      </td>
                      <td className="font-mono-code py-3.5 pr-3 text-center text-[#c6cbd6]">
                        {p.matchesPlayed}
                      </td>
                      <td className="font-mono-code py-3.5 pr-3 text-center">
                        <span className="font-bold text-[#4ade80]">{p.wins}</span>
                        <span className="text-[#6c7280]"> – </span>
                        <span className="text-[#a4aab8]">{p.losses}</span>
                      </td>
                      <td className="font-mono-code py-3.5 pr-3 text-center text-white">
                        {p.winPercentage}%
                      </td>
                      <td className="py-3.5 pr-3 text-center">
                        {p.titles > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#e7c866]">
                            <Trophy className="h-3.5 w-3.5" />
                            {p.titles}
                          </span>
                        ) : (
                          <span className="text-[#6c7280]">—</span>
                        )}
                      </td>
                      <td className="font-mono-code py-3.5 text-right text-base font-bold text-[#e7c866]">
                        {p.rankingPoints}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Player Profile Modal */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="surface-card relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 sm:p-8">
            <button
              onClick={() => setSelectedProfile(null)}
              className="absolute top-4 right-4 rounded-lg p-2 text-[#8e94a4] hover:bg-white/5 hover:text-white"
              aria-label="Close Profile"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#d4af37] px-2.5 py-0.5 text-[10px] font-bold text-[#09090b] uppercase">
                Rank #{selectedProfile.ranking?.rank || "—"}
              </span>
              <span className="rounded bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-[#e7c866] uppercase">
                {selectedProfile.membership.package_name}
              </span>
              <span className="font-mono-code text-xs text-[#8f96a6]">
                {selectedProfile.member_code}
              </span>
            </div>

            <h2 className="font-display mt-3 text-4xl font-bold text-white uppercase">
              {selectedProfile.full_name}
            </h2>
            {selectedProfile.nickname && (
              <p className="text-sm font-semibold text-[#d4af37]">
                &ldquo;{selectedProfile.nickname}&rdquo;
              </p>
            )}
            {selectedProfile.bio && (
              <p className="mt-2 text-sm text-[#a6acb9]">{selectedProfile.bio}</p>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-[#0c0d11] p-3.5">
                <div className="text-[10px] text-[#8f96a6] uppercase">Wins / Losses</div>
                <div className="font-display mt-0.5 text-2xl font-bold text-white">
                  {selectedProfile.ranking?.wins || 0}W–{selectedProfile.ranking?.losses || 0}L
                </div>
              </div>
              <div className="rounded-xl bg-[#0c0d11] p-3.5">
                <div className="text-[10px] text-[#8f96a6] uppercase">Win %</div>
                <div className="font-display mt-0.5 text-2xl font-bold text-[#4ade80]">
                  {selectedProfile.ranking?.winPercentage || 0}%
                </div>
              </div>
              <div className="rounded-xl bg-[#0c0d11] p-3.5">
                <div className="text-[10px] text-[#8f96a6] uppercase">Rating Pts</div>
                <div className="font-display mt-0.5 text-2xl font-bold text-[#e7c866]">
                  {selectedProfile.ranking?.rankingPoints || 0}
                </div>
              </div>
              <div className="rounded-xl bg-[#0c0d11] p-3.5">
                <div className="text-[10px] text-[#8f96a6] uppercase">Loyalty Pts</div>
                <div className="font-display mt-0.5 flex items-center gap-1 text-2xl font-bold text-white">
                  <Award className="h-4 w-4 text-[#d4af37]" />
                  {selectedProfile.loyalty.balance}
                </div>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-xs font-bold tracking-[0.2em] text-[#9fa5b5] uppercase">
                Verified Competition Match History
              </h3>
              <div className="mt-3 space-y-2">
                {selectedProfile.matchHistory.length === 0 ? (
                  <p className="text-xs text-[#7c8291]">No verified competition matches yet.</p>
                ) : (
                  selectedProfile.matchHistory.map((m) => {
                    const won = m.winner_id === selectedProfile.id;
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0b0c10] px-4 py-3 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">
                            {m.player1_name} vs {m.player2_name}
                          </div>
                          <div className="text-[11px] text-[#888e9e]">
                            {m.competition_name} • {m.round_name}
                          </div>
                        </div>
                        <div className="text-right">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              won
                                ? "bg-[#1a2e1f] text-[#4ade80]"
                                : "bg-red-500/15 text-red-300"
                            }`}
                          >
                            {won ? "WIN" : "LOSS"}
                          </span>
                          <div className="font-mono-code mt-1 font-bold text-[#e7c866]">
                            {m.player1_score} – {m.player2_score}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PlayersPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center bg-[#070709] text-sm text-[#9ca2b2]">
          Loading player rankings...
        </div>
      }
    >
      <PlayersContent />
    </Suspense>
  );
}
