"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Gift, Infinity as InfinityIcon, Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useSiteConfig } from "@/components/SiteConfigContext";

const EARNING_MATRIX = [
  { matchup: "Registered Member vs Registered Member", p1: "+1 Point", p2: "+1 Point" },
  { matchup: "Paid Subscriber (Bronze/Silver/Gold) vs Free Member", p1: "+1 Point", p2: "+1 Point" },
  { matchup: "Registered Member vs Unregistered Walk-in", p1: "+1 Point", p2: "0 Points" },
  { matchup: "Unregistered Walk-in vs Unregistered Walk-in", p1: "0 Points", p2: "0 Points" },
];

export default function RewardsPage() {
  const { user, refresh } = useAuth();
  const { config } = useSiteConfig();
  const [redeeming, setRedeeming] = useState(false);
  const [voucher, setVoucher] = useState<string | null>(null);
  const [error, setError] = useState("");

  const handleRedeem = async () => {
    setError("");
    setVoucher(null);
    setRedeeming(true);
    try {
      const res = await fetch("/api/rewards", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to redeem points.");
        return;
      }
      setVoucher(data.voucherCode);
      await refresh();
    } catch {
      setError("Network error while redeeming points.");
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Framaks Rewards • Play. Earn. Redeem.
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Loyalty That Never Expires
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#a4aab8]">
            Every verified game completed at {config.clubName} rewards registered players with
            lifetime loyalty points — whether paid individually at KSh {config.walkInGamePrice} or
            deducted from a Bronze, Silver, or Gold monthly membership.
          </p>

          {/* 3 Hero Metric Blocks */}
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            <div className="surface-card rounded-2xl p-6">
              <Award className="h-6 w-6 text-[#d4af37]" />
              <div className="font-display mt-3 text-4xl font-bold text-white uppercase">
                {config.pointsPerGame} Point{config.pointsPerGame === 1 ? "" : "s"}
              </div>
              <p className="mt-1 text-sm text-[#9ca2b2]">
                Earned per verified completed game by every registered player.
              </p>
            </div>
            <div className="surface-card rounded-2xl border-[#d4af37]/40 p-6">
              <Gift className="h-6 w-6 text-[#d4af37]" />
              <div className="font-display mt-3 text-4xl font-bold text-[#e7c866] uppercase">
                {config.pointsForFreeGame} Points
              </div>
              <p className="mt-1 text-sm text-[#9ca2b2]">
                Instantly redeemable for 1 Free Game worth KSh {config.walkInGamePrice} at any table.
              </p>
            </div>
            <div className="surface-card rounded-2xl p-6">
              <InfinityIcon className="h-6 w-6 text-[#d4af37]" />
              <div className="font-display mt-3 text-4xl font-bold text-white uppercase">
                Never Expire
              </div>
              <p className="mt-1 text-sm text-[#9ca2b2]">
                Points remain safely in your account forever, even if a paid tier expires.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Interactive Balance / Redemption Panel */}
          <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-white uppercase">
              Your Framaks Rewards Wallet
            </h2>

            {user ? (
              <div className="mt-5 space-y-5">
                <div className="rounded-xl border border-[#d4af37]/30 bg-[#12110c] p-5">
                  <div className="text-xs font-semibold tracking-wider text-[#9fa5b5] uppercase">
                    Available Points Balance
                  </div>
                  <div className="font-display mt-1 text-5xl font-bold text-[#e7c866]">
                    {user.loyalty.balance} <span className="text-xl text-white">PTS</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-[#9ea4b3]">
                    <span>Lifetime Earned: {user.loyalty.total_earned}</span>
                    <span>Redeemed: {user.loyalty.total_redeemed}</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#d4af37] transition-all"
                      style={{ width: `${Math.min(100, ((user.loyalty.balance % 30) / 30) * 100 || (user.loyalty.balance >= 30 ? 100 : 0))}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-[#a6acb9]">
                    {user.loyalty.balance >= 30
                      ? `You can redeem ${Math.floor(user.loyalty.balance / 30)} free game(s) right now!`
                      : `${30 - user.loyalty.balance} more verified game(s) until your next free game.`}
                  </p>
                </div>

                {voucher && (
                  <div className="rounded-xl border border-[#4ade80]/30 bg-[#14261a] p-4 text-sm text-[#dcfce7]">
                    <div className="flex items-center gap-2 font-bold text-[#4ade80]">
                      <CheckCircle2 className="h-4 w-4" />
                      Free Game Voucher Issued!
                    </div>
                    <p className="mt-1 text-xs">
                      Show voucher{" "}
                      <span className="font-mono-code font-bold text-white">{voucher}</span>{" "}
                      to your Pool Attendant for 1 Free Game (KSh 30 value).
                    </p>
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                    {error}
                  </div>
                )}

                <button
                  id="redeem-free-game-btn"
                  disabled={redeeming || user.loyalty.balance < 30}
                  onClick={handleRedeem}
                  className="btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-xs uppercase disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {redeeming ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Redeeming 30 Points...
                    </>
                  ) : (
                    "Redeem 30 Points for 1 Free Game"
                  )}
                </button>

                <Link
                  href="/dashboard"
                  className="block text-center text-xs font-semibold text-[#d4af37] hover:underline"
                >
                  View Full Points History in Dashboard &rarr;
                </Link>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <p className="text-sm text-[#a6acb9]">
                  Sign in or create a Free Member account to start collecting Framaks Rewards
                  points on every game you play.
                </p>
                <div className="flex gap-3">
                  <Link
                    href="/register"
                    className="btn-gold flex-1 rounded-xl py-3 text-center text-xs uppercase"
                  >
                    Join Free
                  </Link>
                  <Link
                    href="/login"
                    className="btn-ghost flex-1 rounded-xl py-3 text-center text-xs uppercase"
                  >
                    Sign In
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Earning Rules Table */}
          <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-white uppercase">
              How Points Are Awarded
            </h2>
            <p className="mt-1.5 text-xs text-[#9197a6]">
              Points are calculated strictly server-side only after a Pool Attendant completes
              and verifies a game.
            </p>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] tracking-wider text-[#8f96a6] uppercase">
                    <th className="pb-3 pr-4">Game Matchup</th>
                    <th className="pb-3 pr-4">Player 1</th>
                    <th className="pb-3">Player 2</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-[#d2d6e0]">
                  {EARNING_MATRIX.map((row) => (
                    <tr key={row.matchup}>
                      <td className="py-3.5 pr-4 font-medium">{row.matchup}</td>
                      <td className="py-3.5 pr-4 font-semibold text-[#e7c866]">{row.p1}</td>
                      <td className="py-3.5 font-semibold text-[#e7c866]">{row.p2}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#0c0d11] p-4 text-xs text-[#a4aab8]">
                <strong className="text-white">Non-Transferable:</strong> Points belong
                exclusively to your registered Framaks Arena account and cannot be transferred.
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0c0d11] p-4 text-xs text-[#a4aab8]">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#d4af37]" />
                  Immutable Ledger
                </div>
                Every earned and redeemed point is timestamped and audited in your dashboard.
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
