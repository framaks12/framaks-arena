"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Bell,
  Calendar,
  CheckCircle2,
  Copy,
  Crown,
  Gift,
  History,
  Loader2,
  QrCode,
  Smartphone,
  Trophy,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { MpesaCheckoutModal } from "@/components/MpesaCheckoutModal";

interface DashboardData {
  user: {
    id: string;
    member_code: string;
    qr_token: string;
    full_name: string;
    nickname: string | null;
    email: string;
    phone: string;
    role: string;
  };
  qrDataUrl: string;
  membership: {
    package_id: "gold" | "silver" | "bronze" | "free";
    package_name: string;
    status: string;
    credits_allocated: number;
    credits_remaining: number;
    starts_at: string | null;
    expires_at: string | null;
  };
  loyaltySummary: {
    balance: number;
    total_earned: number;
    total_redeemed: number;
    free_games_available: number;
  };
  loyaltyHistory: {
    id: string;
    type: string;
    points: number;
    balance_after: number;
    description: string;
    created_at: string;
  }[];
  games: {
    id: string;
    table_number: number;
    status: string;
    player1_user_id: string | null;
    player1_name: string;
    player2_name: string;
    player1_credits_deducted: number;
    player2_credits_deducted: number;
    player1_cash_ksh: number;
    player2_cash_ksh: number;
    player1_points_awarded: number;
    player2_points_awarded: number;
    completed_at: string | null;
    started_at: string;
  }[];
  reservations: {
    id: string;
    table_number: number;
    table_name: string;
    booking_date: string;
    start_time: string;
    end_time: string;
    priority_tier: string;
    status: string;
  }[];
  payments: {
    id: string;
    package_name: string | null;
    amount_ksh: number;
    mpesa_receipt_number: string | null;
    phone_number: string;
    status: string;
    payment_method: string;
    payment_type: string;
    result_desc: string | null;
    created_at: string;
  }[];
  competitions: {
    id: string;
    name: string;
    type: string;
    competition_status: string;
    start_date: string;
    priority_tier: string;
    status: string;
  }[];
  matchResults: {
    id: string;
    competition_name: string;
    round_name: string;
    player1_name: string;
    player2_name: string;
    player1_score: number;
    player2_score: number;
    winner_id: string | null;
    status: string;
  }[];
  notifications: {
    id: string;
    category: string;
    subject: string;
    body: string;
    created_at: string;
  }[];
  playerRanking: {
    rank: number;
    wins: number;
    losses: number;
    winPercentage: number;
    rankingPoints: number;
  } | null;
}

export default function MemberDashboardPage() {
  const { user, loading: authLoading, refresh } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "overview" | "games" | "reservations" | "payments" | "rewards" | "competitions" | "notifications"
  >("overview");
  const [mpesaOpen, setMpesaOpen] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [voucherMsg, setVoucherMsg] = useState<string | null>(null);
  const [copiedQr, setCopiedQr] = useState(false);

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const loadedUserIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (!authLoading && user) {
      const isInitialForUser = loadedUserIdRef.current !== user.id;
      loadedUserIdRef.current = user.id;
      loadDashboard(!isInitialForUser);
    } else if (!authLoading && !user) {
      loadedUserIdRef.current = null;
      setLoading(false);
    }
  }, [authLoading, user, loadDashboard]);

  const handleRedeem = async () => {
    setRedeeming(true);
    setVoucherMsg(null);
    try {
      const res = await fetch("/api/rewards", { method: "POST" });
      const json = await res.json();
      if (res.ok) {
        setVoucherMsg(`Redeemed 30 points! Present voucher ${json.voucherCode} at the desk for 1 Free Game.`);
        await Promise.all([loadDashboard(true), refresh()]);
      } else {
        setVoucherMsg(json.error || "Unable to redeem.");
      }
    } finally {
      setRedeeming(false);
    }
  };

  const handleCancelReservation = async (reservationId: string) => {
    const res = await fetch("/api/reservations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId, status: "cancelled" }),
    });
    if (res.ok) loadDashboard(true);
  };

  const copyQrToken = () => {
    if (!data?.user.qr_token) return;
    navigator.clipboard.writeText(data.user.qr_token);
    setCopiedQr(true);
    setTimeout(() => setCopiedQr(false), 2000);
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#070709] text-sm text-[#9ca2b2]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#d4af37]" />
        Loading your Framaks Arena Dashboard...
      </div>
    );
  }

  if (!user || !data) {
    return (
      <div className="bg-[#070709] py-24 text-center">
        <div className="surface-card mx-auto max-w-md rounded-2xl p-8">
          <QrCode className="mx-auto h-10 w-10 text-[#d4af37]" />
          <h1 className="font-display mt-3 text-3xl font-bold text-white uppercase">
            Member Dashboard
          </h1>
          <p className="mt-2 text-sm text-[#9fa5b5]">
            Sign in to access your digital QR membership card, remaining game credits,
            Framaks Rewards balance, and M-Pesa history.
          </p>
          <div className="mt-6 flex gap-3">
            <Link href="/login" className="btn-gold flex-1 rounded-xl py-3 text-xs uppercase">
              Sign In
            </Link>
            <Link href="/register" className="btn-ghost flex-1 rounded-xl py-3 text-xs uppercase">
              Join Free
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const creditPct =
    data.membership.credits_allocated > 0
      ? Math.round((data.membership.credits_remaining / data.membership.credits_allocated) * 100)
      : 0;

  return (
    <div className="bg-[#070709] pb-24">
      {/* Top Banner + Digital Membership QR Card */}
      <section className="border-b border-white/[0.08] py-10 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left Member Welcome & Key KPIs */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <p className="text-xs font-bold tracking-[0.24em] text-[#d4af37] uppercase">
                  Personal Member Dashboard
                </p>
                <h1 className="font-display mt-2 text-4xl font-bold tracking-wide text-white uppercase sm:text-5xl">
                  Welcome back, {data.user.full_name}
                </h1>
                <p className="mt-1 text-sm text-[#989ead]">
                  {data.user.nickname ? `"${data.user.nickname}" • ` : ""}
                  {data.user.email} • {data.user.phone}
                </p>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                <div className="surface-card rounded-xl p-4">
                  <div className="text-[11px] font-semibold tracking-wider text-[#8f96a6] uppercase">
                    Game Credits Left
                  </div>
                  <div className="font-display mt-1 text-3xl font-bold text-[#e7c866]">
                    {data.membership.credits_remaining}
                    {data.membership.credits_allocated > 0 && (
                      <span className="text-base font-normal text-[#8f96a6]">
                        {" "}
                        / {data.membership.credits_allocated}
                      </span>
                    )}
                  </div>
                  {data.membership.credits_allocated > 0 ? (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#d4af37]"
                        style={{ width: `${creditPct}%` }}
                      />
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-[#8f96a6]">Free tier: KSh 30/game</p>
                  )}
                </div>

                <div className="surface-card rounded-xl p-4">
                  <div className="text-[11px] font-semibold tracking-wider text-[#8f96a6] uppercase">
                    Framaks Rewards
                  </div>
                  <div className="font-display mt-1 text-3xl font-bold text-white">
                    {data.loyaltySummary.balance}{" "}
                    <span className="text-base font-normal text-[#d4af37]">PTS</span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#8f96a6]">
                    {data.loyaltySummary.free_games_available} free game(s) ready • Never expire
                  </p>
                </div>

                <div className="surface-card rounded-xl p-4">
                  <div className="text-[11px] font-semibold tracking-wider text-[#8f96a6] uppercase">
                    Official Club Rank
                  </div>
                  <div className="font-display mt-1 text-3xl font-bold text-white">
                    #{data.playerRanking?.rank || "—"}
                  </div>
                  <p className="mt-1 text-[11px] text-[#8f96a6]">
                    {data.playerRanking
                      ? `${data.playerRanking.wins}W–${data.playerRanking.losses}L (${data.playerRanking.winPercentage}%)`
                      : "Enter free tournaments"}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  id="dashboard-renew-mpesa"
                  onClick={() => setMpesaOpen(true)}
                  className="btn-gold inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs uppercase"
                >
                  <Smartphone className="h-4 w-4" />
                  {data.membership.package_id === "free"
                    ? "Upgrade via M-Pesa"
                    : "Renew / Upgrade via M-Pesa"}
                </button>
                <Link
                  href="/reservations"
                  className="btn-ghost inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs uppercase"
                >
                  <Calendar className="h-4 w-4 text-[#d4af37]" />
                  Reserve a Table
                </Link>
                <button
                  disabled={redeeming || data.loyaltySummary.balance < 30}
                  onClick={handleRedeem}
                  className="btn-ghost inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs uppercase disabled:opacity-45"
                >
                  <Gift className="h-4 w-4 text-[#d4af37]" />
                  {redeeming ? "Redeeming..." : "Redeem 30 Pts"}
                </button>
              </div>
              {voucherMsg && (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#4ade80]/30 bg-[#14261a] px-4 py-2.5 text-xs text-[#dcfce7]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ade80]" />
                  <span>{voucherMsg}</span>
                </div>
              )}
            </div>

            {/* Right: Digital Membership Card with Unique QR Code */}
            <div className="lg:col-span-5">
              <div className="keep-dark relative overflow-hidden rounded-2xl border border-[#d4af37]/50 bg-gradient-to-br from-[#191711] via-[#101116] to-[#08080a] p-6 shadow-2xl">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/images/brand/framaks-icon.jpg"
                      alt="Framaks Arena Crest"
                      className="h-10 w-10 rounded-lg border border-[#d4af37]/50 object-cover"
                    />
                    <div>
                      <div className="font-display text-xl font-bold tracking-[0.16em] text-white">
                        FRAMAKS <span className="text-[#d4af37]">ARENA</span>
                      </div>
                      <div className="text-[10px] font-semibold tracking-[0.2em] text-[#9b9376] uppercase">
                        Official Digital Member Card
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#d4af37] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#09090b] uppercase">
                    <Crown className="h-3 w-3" />
                    {data.membership.package_name}
                  </span>
                </div>

                <div className="mt-5 flex items-center gap-5">
                  <div className="shrink-0 overflow-hidden rounded-xl border border-[#d4af37]/40 bg-[#f6e7b9] p-1.5">
                    <img
                      src={data.qrDataUrl}
                      alt={`QR code for ${data.user.member_code}`}
                      className="h-28 w-28"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <div className="text-[10px] tracking-wider text-[#8f96a6] uppercase">
                        Member Name
                      </div>
                      <div className="truncate font-semibold text-white">
                        {data.user.full_name}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] tracking-wider text-[#8f96a6] uppercase">
                        Member ID
                      </div>
                      <div className="font-mono-code text-sm font-bold text-[#e7c866]">
                        {data.user.member_code}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] tracking-wider text-[#8f96a6] uppercase">
                        Valid Until
                      </div>
                      <div className="text-xs text-[#d2d6e0]">
                        {data.membership.expires_at
                          ? new Date(data.membership.expires_at).toLocaleDateString("en-KE", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "Lifetime Free Account"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3">
                  <span className="font-mono-code truncate text-[10px] text-[#8f96a6]">
                    {data.user.qr_token}
                  </span>
                  <button
                    onClick={copyQrToken}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#e7c866] hover:underline"
                  >
                    <Copy className="h-3 w-3" />
                    {copiedQr ? "Copied!" : "Copy QR"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tab Navigation */}
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-4">
          {[
            { id: "overview", label: "Overview" },
            { id: "games", label: `Game History (${data.games.length})` },
            { id: "reservations", label: `Reservations (${data.reservations.length})` },
            { id: "payments", label: `M-Pesa Payments (${data.payments.length})` },
            { id: "rewards", label: `Loyalty Ledger (${data.loyaltyHistory.length})` },
            { id: "competitions", label: `Competitions (${data.competitions.length})` },
            { id: "notifications", label: `Alerts (${data.notifications.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold tracking-wider uppercase transition ${
                activeTab === tab.id
                  ? "bg-[#d4af37] text-[#09090b]"
                  : "bg-white/[0.04] text-[#a6acb9] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Panels */}
        <div className="mt-6">
          {activeTab === "overview" && (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Recent Games */}
              <div className="surface-card rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Recent Arena Games
                  </h2>
                  <History className="h-5 w-5 text-[#d4af37]" />
                </div>
                <div className="mt-4 space-y-2.5">
                  {data.games.slice(0, 5).map((g) => {
                    const isP1 = g.player1_user_id === data.user.id;
                    const credits = isP1 ? g.player1_credits_deducted : g.player2_credits_deducted;
                    const cash = isP1 ? g.player1_cash_ksh : g.player2_cash_ksh;
                    const pts = isP1 ? g.player1_points_awarded : g.player2_points_awarded;
                    return (
                      <div
                        key={g.id}
                        className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-white">
                            {g.player1_name} vs {g.player2_name}
                          </div>
                          <div className="text-[#888e9e]">
                            Table {g.table_number} •{" "}
                            {new Date(g.completed_at || g.started_at).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-[#e7c866]">
                            {credits > 0 ? `-1 Credit` : cash > 0 ? `KSh ${cash}` : "Free/Live"}
                          </div>
                          {pts > 0 && <div className="text-[#4ade80]">+{pts} Reward Pt</div>}
                        </div>
                      </div>
                    );
                  })}
                  {data.games.length === 0 && (
                    <p className="text-xs text-[#7c8291]">No recorded games yet.</p>
                  )}
                </div>
              </div>

              {/* Recent Notifications */}
              <div className="surface-card rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Club Notifications
                  </h2>
                  <Bell className="h-5 w-5 text-[#d4af37]" />
                </div>
                <div className="mt-4 space-y-2.5">
                  {data.notifications.slice(0, 5).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                    >
                      <div className="font-semibold text-white">{n.subject}</div>
                      <p className="mt-1 text-[#9ca2b2]">{n.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "games" && (
            <div className="surface-card rounded-2xl p-6">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Complete Game History
              </h2>
              <div className="mt-4 space-y-2.5">
                {data.games.map((g) => {
                  const isP1 = g.player1_user_id === data.user.id;
                  const credits = isP1 ? g.player1_credits_deducted : g.player2_credits_deducted;
                  const cash = isP1 ? g.player1_cash_ksh : g.player2_cash_ksh;
                  const pts = isP1 ? g.player1_points_awarded : g.player2_points_awarded;
                  return (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0b0c10] p-4 text-xs"
                    >
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {g.player1_name} vs {g.player2_name}
                        </div>
                        <div className="text-[#888e9e]">
                          Table {g.table_number} • Status: {g.status.toUpperCase()} •{" "}
                          {new Date(g.completed_at || g.started_at).toLocaleString()}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-[#e7c866]">
                          {credits > 0 ? "-1 Credit Deducted" : cash > 0 ? `KSh ${cash} Paid` : "In Progress"}
                        </div>
                        {pts > 0 && <div className="text-[#4ade80]">+{pts} Loyalty Point</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "reservations" && (
            <div className="surface-card rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  Your Table Reservations
                </h2>
                <Link href="/reservations" className="btn-gold rounded-lg px-4 py-2 text-xs uppercase">
                  New Reservation
                </Link>
              </div>
              <div className="mt-4 space-y-2.5">
                {data.reservations.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0b0c10] p-4 text-xs"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {r.table_name} — {r.booking_date} ({r.start_time}–{r.end_time})
                      </div>
                      <div className="text-[#8f96a6]">
                        Priority: {r.priority_tier.toUpperCase()} • Status:{" "}
                        <span className="font-bold text-[#e7c866] uppercase">{r.status}</span>
                      </div>
                    </div>
                    {r.status === "confirmed" && (
                      <button
                        onClick={() => handleCancelReservation(r.id)}
                        className="rounded-lg border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/15"
                      >
                        Cancel Booking
                      </button>
                    )}
                  </div>
                ))}
                {data.reservations.length === 0 && (
                  <p className="text-xs text-[#7c8291]">You have no reservations yet.</p>
                )}
              </div>
            </div>
          )}

          {activeTab === "payments" && (
            <div className="surface-card rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  M-Pesa Payment History
                </h2>
                <button
                  onClick={() => setMpesaOpen(true)}
                  className="btn-gold rounded-lg px-4 py-2 text-xs uppercase"
                >
                  New M-Pesa Subscription
                </button>
              </div>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] tracking-wider text-[#8f96a6] uppercase">
                      <th className="pb-3 pr-4">Date</th>
                      <th className="pb-3 pr-4">Package / Type</th>
                      <th className="pb-3 pr-4">Receipt Ref</th>
                      <th className="pb-3 pr-4">Amount</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 text-[#9fa5b5]">
                          {new Date(p.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3 pr-4 font-semibold text-white">
                          {p.package_name || p.payment_type.replace("_", " ")}
                        </td>
                        <td className="font-mono-code py-3 pr-4 text-[#e7c866]">
                          {p.mpesa_receipt_number || "—"}
                        </td>
                        <td className="font-mono-code py-3 pr-4 font-bold text-white">
                          KSh {p.amount_ksh.toLocaleString()}
                        </td>
                        <td className="py-3">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                              p.status === "completed"
                                ? "bg-[#1a2e1f] text-[#4ade80]"
                                : p.status === "pending"
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-red-500/15 text-red-300"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "rewards" && (
            <div className="surface-card rounded-2xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Framaks Rewards Points Ledger
                  </h2>
                  <p className="text-xs text-[#8f96a6]">
                    Available: {data.loyaltySummary.balance} pts • Earned:{" "}
                    {data.loyaltySummary.total_earned} • Redeemed:{" "}
                    {data.loyaltySummary.total_redeemed}
                  </p>
                </div>
                <button
                  disabled={redeeming || data.loyaltySummary.balance < 30}
                  onClick={handleRedeem}
                  className="btn-gold inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs uppercase disabled:opacity-45"
                >
                  <Award className="h-4 w-4" />
                  Redeem 30 Pts for Free Game
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {data.loyaltyHistory.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{t.description}</div>
                      <div className="text-[#888e9e]">
                        {new Date(t.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`font-mono-code font-bold ${
                          t.points > 0 ? "text-[#4ade80]" : "text-[#e7c866]"
                        }`}
                      >
                        {t.points > 0 ? `+${t.points}` : t.points} pts
                      </div>
                      <div className="text-[10px] text-[#7c8291]">
                        Bal: {t.balance_after} pts
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "competitions" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="surface-card rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Registered Competitions
                  </h2>
                  <Trophy className="h-5 w-5 text-[#d4af37]" />
                </div>
                <div className="mt-4 space-y-2.5">
                  {data.competitions.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-white/[0.06] bg-[#0b0c10] p-4 text-xs"
                    >
                      <div className="font-semibold text-white">{c.name}</div>
                      <div className="mt-1 text-[#8f96a6]">
                        {c.type.toUpperCase()} • Starts {c.start_date} • Status:{" "}
                        <span className="text-[#e7c866] uppercase">{c.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card rounded-2xl p-6">
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  Official Match Results
                </h2>
                <div className="mt-4 space-y-2.5">
                  {data.matchResults.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0b0c10] p-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {m.player1_name} vs {m.player2_name}
                        </div>
                        <div className="text-[#888e9e]">
                          {m.competition_name} • {m.round_name}
                        </div>
                      </div>
                      <div className="font-mono-code font-bold text-[#e7c866]">
                        {m.status === "completed"
                          ? `${m.player1_score} – ${m.player2_score}`
                          : "Scheduled"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="surface-card rounded-2xl p-6">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Automated Email &amp; Club Notifications
              </h2>
              <div className="mt-4 space-y-3">
                {data.notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-white/[0.06] bg-[#0b0c10] p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{n.subject}</span>
                      <span className="text-[10px] text-[#7c8291]">
                        {new Date(n.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#a4aab8]">{n.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <MpesaCheckoutModal
        open={mpesaOpen}
        onClose={() => setMpesaOpen(false)}
        defaultPackageId={
          data.membership.package_id === "free" ? "gold" : data.membership.package_id
        }
        defaultPhone={data.user.phone}
        onSuccess={() => {
          loadDashboard(true);
          refresh();
        }}
      />
    </div>
  );
}
