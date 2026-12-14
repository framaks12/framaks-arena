"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Trophy, Users, Calendar, CheckCircle2, Loader2, Crown, Sparkles } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

interface Match {
  id: string;
  round_number: number;
  round_name: string;
  match_order: number;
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

interface Competition {
  id: string;
  name: string;
  type: string;
  format: string;
  status: string;
  start_date: string;
  end_date: string | null;
  max_players: number;
  registeredCount: number;
  isRegistered: boolean;
  prize_description: string;
  description: string;
  champion_name: string | null;
  matches: Match[];
}

export default function TournamentsPage() {
  const { user } = useAuth();
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [scoreInputs, setScoreInputs] = useState<Record<string, { p1: string; p2: string }>>({});

  const isStaff =
    user && ["super_admin", "pool_attendant", "tournament_manager"].includes(user.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/competitions?type=tournament", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCompetitions(data.competitions || []);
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
    setFeedback(null);
    try {
      const res = await fetch("/api/competitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "register", competitionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Registration failed" });
      } else {
        setFeedback({ type: "ok", text: "You are officially registered (Free Entry)!" });
        load();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateFixtures = async (competitionId: string) => {
    setBusyId(competitionId);
    setFeedback(null);
    try {
      const res = await fetch("/api/competitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate_fixtures", competitionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Failed to generate fixtures" });
      } else {
        setFeedback({ type: "ok", text: `Generated ${data.fixturesCount} bracket fixtures!` });
        load();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmResult = async (matchId: string) => {
    const inp = scoreInputs[matchId];
    if (!inp) return;
    setBusyId(matchId);
    setFeedback(null);
    try {
      const res = await fetch("/api/competitions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "record_result",
          matchId,
          player1Score: Number(inp.p1),
          player2Score: Number(inp.p2),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Failed to save result" });
      } else {
        setFeedback({ type: "ok", text: "Match result confirmed & bracket updated!" });
        load();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-[#070709] pb-24">
      <section className="keep-dark relative overflow-hidden border-b border-white/[0.08] bg-[#070709] py-16">
        <div className="absolute inset-0">
          <img
            src="/images/tournament-break.jpg"
            alt="Framaks Arena Tournament"
            className="h-full w-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070709] via-[#070709]/90 to-[#070709]/65" />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Free-Entry Club Championships
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Tournaments &amp; Live Brackets
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#b4bac8]">
            Weekly shootouts, monthly single-elimination championships, and double-elimination
            cups. All Framaks Arena competitions are{" "}
            <strong className="text-white">free to enter</strong> for registered members — with
            early seeding priority for Gold and Silver tiers.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        {feedback && (
          <div
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              feedback.type === "ok"
                ? "border-[#4ade80]/30 bg-[#14261a] text-[#dcfce7]"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20 text-[#9ca2b2]">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#d4af37]" />
            Loading arena tournaments...
          </div>
        ) : (
          <div className="space-y-8">
            {competitions.map((comp) => {
              const roundsMap = new Map<string, Match[]>();
              for (const m of comp.matches) {
                const key = `${m.round_number}:${m.round_name}`;
                if (!roundsMap.has(key)) roundsMap.set(key, []);
                roundsMap.get(key)!.push(m);
              }
              const rounds = Array.from(roundsMap.entries());

              return (
                <div key={comp.id} className="surface-card rounded-2xl p-6 sm:p-8">
                  <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                            comp.status === "in_progress"
                              ? "bg-[#d4af37] text-[#09090b]"
                              : comp.status === "registration_open"
                              ? "bg-[#1a2e1f] text-[#4ade80]"
                              : "bg-white/10 text-[#c4c8d4]"
                          }`}
                        >
                          {comp.status.replace("_", " ")}
                        </span>
                        <span className="rounded bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#e7c866] uppercase">
                          Free Entry • {comp.format.replace("_", " ")}
                        </span>
                      </div>
                      <h2 className="font-display mt-2.5 text-3xl font-bold text-white uppercase">
                        {comp.name}
                      </h2>
                      <p className="mt-1.5 max-w-2xl text-sm text-[#a6acb9]">
                        {comp.description}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-[#9197a6]">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#d4af37]" />
                          Starts {comp.start_date}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-[#d4af37]" />
                          {comp.registeredCount} / {comp.max_players} Players
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[#e7c866]">
                          <Trophy className="h-3.5 w-3.5" />
                          {comp.prize_description}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      {comp.champion_name && (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-[#d4af37]/40 bg-[#18150d] px-4 py-2.5 text-xs font-bold text-[#e7c866]">
                          <Crown className="h-4 w-4" />
                          Champion: {comp.champion_name}
                        </div>
                      )}

                      {comp.status !== "completed" &&
                        (user ? (
                          comp.isRegistered ? (
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#4ade80]/30 bg-[#14261a] px-4 py-2.5 text-xs font-bold text-[#4ade80]">
                              <CheckCircle2 className="h-4 w-4" />
                              Registered
                            </span>
                          ) : (
                            <button
                              disabled={busyId === comp.id}
                              onClick={() => handleRegister(comp.id)}
                              className="btn-gold rounded-xl px-5 py-3 text-xs uppercase"
                            >
                              {busyId === comp.id ? "Registering..." : "Enter Free Now"}
                            </button>
                          )
                        ) : (
                          <Link
                            href="/login"
                            className="btn-gold rounded-xl px-5 py-3 text-xs uppercase"
                          >
                            Sign In to Enter Free
                          </Link>
                        ))}

                      {isStaff && comp.status === "registration_open" && comp.registeredCount >= 2 && (
                        <button
                          disabled={busyId === comp.id}
                          onClick={() => handleGenerateFixtures(comp.id)}
                          className="btn-ghost inline-flex items-center gap-1.5 rounded-xl px-4 py-3 text-xs uppercase"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#d4af37]" />
                          Generate Bracket
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bracket View */}
                  {rounds.length > 0 && (
                    <div className="mt-6">
                      <h3 className="text-xs font-bold tracking-[0.2em] text-[#9fa5b5] uppercase">
                        Tournament Bracket &amp; Official Fixtures
                      </h3>
                      <div className="mt-4 grid gap-4 md:grid-cols-3">
                        {rounds.map(([roundKey, matches]) => {
                          const roundName = roundKey.split(":")[1];
                          return (
                            <div key={roundKey} className="space-y-3">
                              <div className="rounded-lg bg-white/[0.04] px-3 py-1.5 text-xs font-bold tracking-wider text-[#e7c866] uppercase">
                                {roundName}
                              </div>
                              {matches.map((m) => {
                                const canScore =
                                  isStaff &&
                                  m.status !== "completed" &&
                                  m.player1_id &&
                                  m.player2_id;
                                const sc = scoreInputs[m.id] || { p1: "5", p2: "3" };
                                return (
                                  <div
                                    key={m.id}
                                    className="rounded-xl border border-white/[0.08] bg-[#0b0c10] p-3.5 text-xs"
                                  >
                                    <div className="mb-2 flex items-center justify-between text-[10px] text-[#7c8291]">
                                      <span>
                                        Match #{m.match_order}
                                        {m.table_number ? ` • Table ${m.table_number}` : ""}
                                      </span>
                                      <span className="uppercase">{m.status}</span>
                                    </div>
                                    <div
                                      className={`flex items-center justify-between rounded-md px-2.5 py-1.5 ${
                                        m.winner_id && m.winner_id === m.player1_id
                                          ? "bg-[#d4af37]/15 font-bold text-[#e7c866]"
                                          : "text-[#d2d6e0]"
                                      }`}
                                    >
                                      <span>{m.player1_name || "TBD"}</span>
                                      <span className="font-mono-code font-bold">
                                        {m.status === "completed" ? m.player1_score : "—"}
                                      </span>
                                    </div>
                                    <div
                                      className={`mt-1 flex items-center justify-between rounded-md px-2.5 py-1.5 ${
                                        m.winner_id && m.winner_id === m.player2_id
                                          ? "bg-[#d4af37]/15 font-bold text-[#e7c866]"
                                          : "text-[#d2d6e0]"
                                      }`}
                                    >
                                      <span>{m.player2_name || "TBD"}</span>
                                      <span className="font-mono-code font-bold">
                                        {m.status === "completed" ? m.player2_score : "—"}
                                      </span>
                                    </div>

                                    {canScore && (
                                      <div className="mt-3 flex items-center gap-1.5 border-t border-white/[0.07] pt-2.5">
                                        <input
                                          type="number"
                                          min={0}
                                          max={15}
                                          value={sc.p1}
                                          onChange={(e) =>
                                            setScoreInputs({
                                              ...scoreInputs,
                                              [m.id]: { ...sc, p1: e.target.value },
                                            })
                                          }
                                          className="input-dark w-14 rounded px-2 py-1 text-center text-xs"
                                        />
                                        <span className="text-[#7c8291]">–</span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={15}
                                          value={sc.p2}
                                          onChange={(e) =>
                                            setScoreInputs({
                                              ...scoreInputs,
                                              [m.id]: { ...sc, p2: e.target.value },
                                            })
                                          }
                                          className="input-dark w-14 rounded px-2 py-1 text-center text-xs"
                                        />
                                        <button
                                          disabled={busyId === m.id}
                                          onClick={() => handleConfirmResult(m.id)}
                                          className="btn-gold ml-auto rounded px-2.5 py-1 text-[10px] uppercase"
                                        >
                                          Confirm
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
