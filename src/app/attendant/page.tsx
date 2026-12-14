"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  Play,
  QrCode,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useSiteConfig } from "@/components/SiteConfigContext";

interface MemberItem {
  id: string;
  member_code: string;
  qr_token: string;
  full_name: string;
  nickname: string | null;
  email: string;
  phone: string;
  membership: {
    package_id: string;
    package_name: string;
    credits_remaining: number;
    expires_at: string | null;
  };
  loyalty: {
    balance: number;
  };
}

interface EnrichedTable {
  id: string;
  table_number: number;
  name: string;
  status: string;
  gamesToday: number;
  activeGame: {
    id: string;
    player1_name: string;
    player2_name: string;
    player1_type: string;
    player2_type: string;
    started_at: string;
  } | null;
  nextReservation: {
    id: string;
    guest_name: string;
    start_time: string;
    priority_tier: string;
  } | null;
}

interface GameRow {
  id: string;
  table_number: number;
  status: string;
  player1_name: string;
  player2_name: string;
  player1_credits_deducted: number;
  player2_credits_deducted: number;
  player1_cash_ksh: number;
  player2_cash_ksh: number;
  player1_points_awarded: number;
  player2_points_awarded: number;
  payment_method: string;
  completed_at: string | null;
  started_at: string;
}

interface ReservationRow {
  id: string;
  table_number: number;
  guest_name: string;
  guest_phone: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  priority_tier: string;
  status: string;
}

export default function AttendantDeskPage() {
  const { user, loading: authLoading } = useAuth();
  const { config } = useSiteConfig();
  const [tables, setTables] = useState<EnrichedTable[]>([]);
  const [recentGames, setRecentGames] = useState<GameRow[]>([]);
  const [reservations, setReservations] = useState<ReservationRow[]>([]);
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Game form state
  const [tableId, setTableId] = useState("table-1");
  const [p1Mode, setP1Mode] = useState<"member" | "walk_in">("member");
  const [p1MemberId, setP1MemberId] = useState("");
  const [p1WalkInName, setP1WalkInName] = useState("Walk-in Guest 1");
  const [p1Redeem, setP1Redeem] = useState(false);

  const [p2Mode, setP2Mode] = useState<"member" | "walk_in">("walk_in");
  const [p2MemberId, setP2MemberId] = useState("");
  const [p2WalkInName, setP2WalkInName] = useState("Walk-in Guest 2");
  const [p2Redeem, setP2Redeem] = useState(false);

  const [cashMethod, setCashMethod] = useState<"cash" | "mpesa">("cash");

  // Quick Assisted Free Member Registration
  const [assistOpen, setAssistOpen] = useState(false);
  const [assistForm, setAssistForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "Member@2026!",
  });

  const isAuthorized =
    user && ["pool_attendant", "super_admin", "branch_manager"].includes(user.role);

  const loadData = useCallback(async (q = "") => {
    try {
      const qs = q ? `?search=${encodeURIComponent(q)}` : "";
      const res = await fetch(`/api/games${qs}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables || []);
        setRecentGames(data.recentGames || []);
        setReservations(data.todayReservations || []);
        setMembers(data.members || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthorized) {
      loadData(search);
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isAuthorized, search, loadData]);

  const getMember = (id: string) => members.find((m) => m.id === id);
  const p1Member = p1Mode === "member" ? getMember(p1MemberId) : undefined;
  const p2Member = p2Mode === "member" ? getMember(p2MemberId) : undefined;

  const previewPlayerCost = (
    mode: "member" | "walk_in",
    member: MemberItem | undefined,
    redeem: boolean
  ) => {
    if (mode === "walk_in" || !member) return { label: "KSh 30 cash • 0 pts", credits: 0, cash: 30, pts: 0 };
    if (redeem && member.loyalty.balance >= 30) {
      return { label: "30 pts redeemed • +1 pt", credits: 0, cash: 0, pts: 1 };
    }
    if (member.membership.package_id !== "free" && member.membership.credits_remaining > 0) {
      return { label: "-1 credit • +1 pt", credits: 1, cash: 0, pts: 1 };
    }
    return { label: "KSh 30 fee • +1 pt", credits: 0, cash: 30, pts: 1 };
  };

  const p1Preview = previewPlayerCost(p1Mode, p1Member, p1Redeem);
  const p2Preview = previewPlayerCost(p2Mode, p2Member, p2Redeem);

  const buildPlayerPayload = (
    mode: "member" | "walk_in",
    member: MemberItem | undefined,
    walkInName: string,
    redeem: boolean
  ) => {
    if (mode === "walk_in" || !member) {
      return { type: "walk_in", name: walkInName };
    }
    const isPaid =
      member.membership.package_id !== "free" && member.membership.credits_remaining > 0;
    return {
      type: isPaid ? "paid_member" : "free_member",
      userId: member.id,
      name: member.full_name,
      redeemFreeGame: redeem,
    };
  };

  const submitGame = async (action: "start" | "quick_complete") => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          tableId,
          idempotencyKey: `desk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          player1: buildPlayerPayload(p1Mode, p1Member, p1WalkInName, p1Redeem),
          player2: buildPlayerPayload(p2Mode, p2Member, p2WalkInName, p2Redeem),
          cashPaymentMethod: cashMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not record game." });
      } else if (action === "start") {
        setBanner({ type: "ok", text: "Game started — table marked OCCUPIED." });
        loadData(search);
      } else {
        const s = data.summary;
        setBanner({
          type: "ok",
          text: `Game completed! Deducted ${s.totalCreditsDeducted} credit(s), collected KSh ${s.totalCashKsh}, awarded +${s.totalPointsAwarded} loyalty point(s).`,
        });
        setP1Redeem(false);
        setP2Redeem(false);
        loadData(search);
      }
    } finally {
      setBusy(false);
    }
  };

  const completeLiveGame = async (gameId: string) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete", gameId, cashPaymentMethod: cashMethod }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not complete game" });
      } else {
        const s = data.summary;
        setBanner({
          type: "ok",
          text: `Settled! ${s.totalCreditsDeducted} credit(s) deducted, KSh ${s.totalCashKsh} collected, +${s.totalPointsAwarded} loyalty point(s) awarded. Table is now AVAILABLE.`,
        });
        loadData(search);
      }
    } finally {
      setBusy(false);
    }
  };

  const updateTableStatus = async (tId: string, status: string) => {
    await fetch("/api/tables", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tableId: tId, status }),
    });
    loadData(search);
  };

  const updateResStatus = async (reservationId: string, status: string) => {
    await fetch("/api/reservations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId, status }),
    });
    loadData(search);
  };

  const handleAssistRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...assistForm, assistMode: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not register member" });
      } else {
        setBanner({
          type: "ok",
          text: `Registered Free Member ${data.user.fullName} (${data.user.memberCode})!`,
        });
        setAssistOpen(false);
        setAssistForm({ fullName: "", email: "", phone: "", password: "Member@2026!" });
        loadData("");
      }
    } finally {
      setBusy(false);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#070709] text-sm text-[#9ca2b2]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#d4af37]" />
        Loading Pool Attendant Operations Desk...
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="bg-[#070709] py-24 text-center">
        <div className="surface-card mx-auto max-w-md rounded-2xl p-8">
          <ClipboardList className="mx-auto h-10 w-10 text-[#d4af37]" />
          <h1 className="font-display mt-3 text-3xl font-bold text-white uppercase">
            Staff Access Required
          </h1>
          <p className="mt-2 text-sm text-[#9fa5b5]">
            Sign in with a Pool Attendant or Super Admin account to access daily game
            operations, QR check-in, and table controls.
          </p>
          <Link href="/login" className="btn-gold mt-6 inline-block rounded-xl px-6 py-3 text-xs uppercase">
            Go to Staff Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#070709] pb-24">
      {/* Header */}
      <section className="border-b border-white/[0.08] py-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <p className="text-xs font-bold tracking-[0.24em] text-[#d4af37] uppercase">
              Pool Attendant Operations Desk
            </p>
            <h1 className="font-display mt-1 text-4xl font-bold text-white uppercase">
              Daily Arena Control • {config.tableCount} Championship Tables
            </h1>
            <p className="mt-1 text-xs text-[#9197a6]">
              On Duty: <strong className="text-white">{user.full_name}</strong> ({user.role.replace("_", " ")}) • Open {config.hoursDisplay}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => setAssistOpen((v) => !v)}
              className="btn-gold inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs uppercase"
            >
              <UserPlus className="h-4 w-4" />
              Assist Free Registration
            </button>
            <Link
              href="/tournaments"
              className="btn-ghost rounded-xl px-4 py-2.5 text-xs uppercase"
            >
              Confirm Match Scores
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-8 px-4 pt-8 sm:px-6 lg:px-8">
        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              banner.type === "ok"
                ? "border-[#4ade80]/30 bg-[#14261a] text-[#dcfce7]"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* Assisted Free Registration Drawer */}
        {assistOpen && (
          <form
            onSubmit={handleAssistRegister}
            className="surface-card rounded-2xl border-[#d4af37]/40 p-6"
          >
            <h2 className="font-display text-2xl font-bold text-white uppercase">
              Assist Walk-in Free Member Registration
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <input
                required
                placeholder="Full Name"
                value={assistForm.fullName}
                onChange={(e) => setAssistForm({ ...assistForm, fullName: e.target.value })}
                className="input-dark rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={assistForm.email}
                onChange={(e) => setAssistForm({ ...assistForm, email: e.target.value })}
                className="input-dark rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                required
                placeholder="Phone (07xx...)"
                value={assistForm.phone}
                onChange={(e) => setAssistForm({ ...assistForm, phone: e.target.value })}
                className="input-dark rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button
                disabled={busy}
                type="submit"
                className="btn-gold rounded-xl px-4 py-2.5 text-xs uppercase"
              >
                Register Member
              </button>
            </div>
          </form>
        )}

        {/* LIVE 3-TABLE STATUS BOARD */}
        <div className="grid gap-5 md:grid-cols-3">
          {tables.map((t) => (
            <div key={t.id} className="surface-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Table {t.table_number}
                  </h2>
                  <select
                    value={t.status}
                    onChange={(e) => updateTableStatus(t.id, e.target.value)}
                    className="input-dark rounded-lg px-2.5 py-1 text-xs font-bold uppercase"
                  >
                    <option value="available">Available</option>
                    <option value="occupied">Occupied</option>
                    <option value="reserved">Reserved</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
                <p className="text-xs text-[#d4af37]">{t.name.replace(`Table ${t.table_number} — `, "")}</p>

                {t.activeGame ? (
                  <div className="mt-4 rounded-xl border border-[#d4af37]/35 bg-[#15140e] p-3.5 text-xs">
                    <div className="font-bold tracking-wider text-[#e7c866] uppercase">
                      Live Game In Progress
                    </div>
                    <div className="mt-1 font-semibold text-white">
                      {t.activeGame.player1_name} vs {t.activeGame.player2_name}
                    </div>
                    <button
                      disabled={busy}
                      onClick={() => completeLiveGame(t.activeGame!.id)}
                      className="btn-gold mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] uppercase"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Complete &amp; Settle Game
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs text-[#8f96a6]">
                    No active game on Table {t.table_number}.
                  </div>
                )}

                {t.nextReservation && (
                  <div className="mt-3 text-xs text-[#a6acb9]">
                    Next Booking:{" "}
                    <strong className="text-white">
                      {t.nextReservation.start_time} — {t.nextReservation.guest_name}
                    </strong>{" "}
                    ({t.nextReservation.priority_tier.toUpperCase()})
                  </div>
                )}
              </div>

              <div className="mt-4 border-t border-white/[0.07] pt-3 text-[11px] text-[#7c8291]">
                Completed Games Today: <strong className="text-white">{t.gamesToday}</strong>
              </div>
            </div>
          ))}
        </div>

        {/* GAME RECORDER + QR MEMBER LOOKUP */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* QR Scanner & Member Directory */}
          <div className="surface-card rounded-2xl p-6 lg:col-span-5">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#d4af37]" />
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Scan QR / Search Member
              </h2>
            </div>
            <div className="relative mt-4">
              <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#7c8291]" />
              <input
                id="attendant-member-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Paste QR token (FRAMAKS:QR:...), name, or FA-2026..."
                className="input-dark w-full rounded-xl py-3 pr-4 pl-10 text-xs"
              />
            </div>

            <div className="mt-4 max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{m.full_name}</span>
                    <span className="rounded bg-[#d4af37]/15 px-2 py-0.5 text-[10px] font-bold text-[#e7c866] uppercase">
                      {m.membership.package_name}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#8f96a6]">
                    <span className="font-mono-code">{m.member_code}</span>
                    <span>
                      Credits: <strong className="text-white">{m.membership.credits_remaining}</strong> • Pts:{" "}
                      <strong className="text-[#4ade80]">{m.loyalty.balance}</strong>
                    </span>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setP1Mode("member");
                        setP1MemberId(m.id);
                      }}
                      className="flex-1 rounded-md border border-white/15 bg-white/5 py-1.5 text-[10px] font-bold text-white uppercase hover:border-[#d4af37]"
                    >
                      Set Player 1
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setP2Mode("member");
                        setP2MemberId(m.id);
                      }}
                      className="flex-1 rounded-md border border-white/15 bg-white/5 py-1.5 text-[10px] font-bold text-white uppercase hover:border-[#d4af37]"
                    >
                      Set Player 2
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Game Recording & Automatic Credit / Points Calculator */}
          <div className="surface-card rounded-2xl p-6 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Record Pool Game &amp; Settle Credits
              </h2>
              <select
                value={tableId}
                onChange={(e) => setTableId(e.target.value)}
                className="input-dark rounded-lg px-3 py-1.5 text-xs font-bold"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    Table {t.table_number} ({t.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {/* Player 1 */}
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0c10] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wider text-[#d4af37] uppercase">
                    Player 1
                  </span>
                  <div className="flex gap-1">
                    {(["member", "walk_in"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setP1Mode(m)}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          p1Mode === m ? "bg-[#d4af37] text-[#09090b]" : "bg-white/5 text-[#9ca2b2]"
                        }`}
                      >
                        {m.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>

                {p1Mode === "member" ? (
                  <select
                    value={p1MemberId}
                    onChange={(e) => setP1MemberId(e.target.value)}
                    className="input-dark mt-3 w-full rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="">-- Select Member --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.membership.package_id.toUpperCase()} • {m.membership.credits_remaining} cr)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={p1WalkInName}
                    onChange={(e) => setP1WalkInName(e.target.value)}
                    className="input-dark mt-3 w-full rounded-lg px-3 py-2 text-xs"
                    placeholder="Walk-in Player 1 Name"
                  />
                )}

                {p1Member && p1Member.loyalty.balance >= 30 && (
                  <label className="mt-2.5 flex items-center gap-2 text-[11px] text-[#e7c866]">
                    <input
                      type="checkbox"
                      checked={p1Redeem}
                      onChange={(e) => setP1Redeem(e.target.checked)}
                    />
                    Redeem 30 loyalty pts for free game ({p1Member.loyalty.balance} avail)
                  </label>
                )}

                <div className="mt-3 rounded bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#c6cbd6]">
                  Settlement: <strong className="text-[#e7c866]">{p1Preview.label}</strong>
                </div>
              </div>

              {/* Player 2 */}
              <div className="rounded-xl border border-white/[0.08] bg-[#0b0c10] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold tracking-wider text-[#d4af37] uppercase">
                    Player 2
                  </span>
                  <div className="flex gap-1">
                    {(["member", "walk_in"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setP2Mode(m)}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          p2Mode === m ? "bg-[#d4af37] text-[#09090b]" : "bg-white/5 text-[#9ca2b2]"
                        }`}
                      >
                        {m.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>

                {p2Mode === "member" ? (
                  <select
                    value={p2MemberId}
                    onChange={(e) => setP2MemberId(e.target.value)}
                    className="input-dark mt-3 w-full rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="">-- Select Member --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.membership.package_id.toUpperCase()} • {m.membership.credits_remaining} cr)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={p2WalkInName}
                    onChange={(e) => setP2WalkInName(e.target.value)}
                    className="input-dark mt-3 w-full rounded-lg px-3 py-2 text-xs"
                    placeholder="Walk-in Player 2 Name"
                  />
                )}

                {p2Member && p2Member.loyalty.balance >= 30 && (
                  <label className="mt-2.5 flex items-center gap-2 text-[11px] text-[#e7c866]">
                    <input
                      type="checkbox"
                      checked={p2Redeem}
                      onChange={(e) => setP2Redeem(e.target.checked)}
                    />
                    Redeem 30 loyalty pts for free game ({p2Member.loyalty.balance} avail)
                  </label>
                )}

                <div className="mt-3 rounded bg-white/[0.04] px-2.5 py-1.5 text-[11px] text-[#c6cbd6]">
                  Settlement: <strong className="text-[#e7c866]">{p2Preview.label}</strong>
                </div>
              </div>
            </div>

            {/* Automatic Summary Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#d4af37]/30 bg-[#14130d] p-4 text-xs">
              <div className="space-x-4">
                <span>
                  Credits: <strong className="text-[#e7c866]">{p1Preview.credits + p2Preview.credits}</strong>
                </span>
                <span>
                  Walk-in / Free Fee:{" "}
                  <strong className="text-white">KSh {p1Preview.cash + p2Preview.cash}</strong>
                </span>
                <span>
                  Loyalty Awarded:{" "}
                  <strong className="text-[#4ade80]">+{p1Preview.pts + p2Preview.pts} pts</strong>
                </span>
              </div>
              <select
                value={cashMethod}
                onChange={(e) => setCashMethod(e.target.value as "cash" | "mpesa")}
                className="input-dark rounded-lg px-2.5 py-1 text-xs"
              >
                <option value="cash">Walk-in Paid: Cash</option>
                <option value="mpesa">Walk-in Paid: M-Pesa</option>
              </select>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                id="attendant-start-game-btn"
                disabled={busy}
                onClick={() => submitGame("start")}
                className="btn-ghost inline-flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs uppercase"
              >
                <Play className="h-4 w-4 text-[#d4af37]" />
                Start Live Game
              </button>
              <button
                id="attendant-complete-game-btn"
                disabled={busy}
                onClick={() => submitGame("quick_complete")}
                className="btn-gold inline-flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-xs uppercase"
              >
                <CheckCircle2 className="h-4 w-4" />
                Record &amp; Complete Game Now
              </button>
            </div>
          </div>
        </div>

        {/* Reservations Queue & Recent Completed Games */}
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="surface-card rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Upcoming Table Reservations
              </h2>
              <Users className="h-5 w-5 text-[#d4af37]" />
            </div>
            <div className="mt-4 space-y-2.5">
              {reservations.slice(0, 8).map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      Table {r.table_number} • {r.booking_date} ({r.start_time}–{r.end_time})
                    </div>
                    <div className="text-[#8f96a6]">
                      {r.guest_name} • {r.priority_tier.toUpperCase()} •{" "}
                      <span className="text-[#e7c866] uppercase">{r.status}</span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    {r.status === "confirmed" && (
                      <button
                        onClick={() => updateResStatus(r.id, "checked_in")}
                        className="rounded bg-[#1a2e1f] px-2.5 py-1 text-[10px] font-bold text-[#4ade80] uppercase"
                      >
                        Check In
                      </button>
                    )}
                    {r.status !== "cancelled" && r.status !== "completed" && (
                      <button
                        onClick={() => updateResStatus(r.id, "cancelled")}
                        className="rounded bg-red-500/15 px-2.5 py-1 text-[10px] font-bold text-red-300 uppercase"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold text-white uppercase">
              Daily Game Activity Log
            </h2>
            <div className="mt-4 space-y-2.5">
              {recentGames.slice(0, 8).map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">
                      T{g.table_number}: {g.player1_name} vs {g.player2_name}
                    </div>
                    <div className="text-[#888e9e]">
                      {g.status.toUpperCase()} • {g.payment_method.toUpperCase()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-code font-bold text-[#e7c866]">
                      {g.player1_credits_deducted + g.player2_credits_deducted} cr • KSh{" "}
                      {g.player1_cash_ksh + g.player2_cash_ksh}
                    </div>
                    <div className="text-[10px] text-[#4ade80]">
                      +{g.player1_points_awarded + g.player2_points_awarded} loyalty pts
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
