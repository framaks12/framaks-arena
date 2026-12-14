"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Crown, ShieldCheck, Smartphone, Info } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { MpesaCheckoutModal } from "@/components/MpesaCheckoutModal";

const PACKAGES = [
  {
    id: "free" as const,
    name: "Free Member",
    price: 0,
    credits: 0,
    subtitle: "Pay KSh 30 per game",
    priority: "Standard Access",
    featured: false,
    features: [
      "Free account registration",
      "Pay KSh 30 per completed game",
      "Earn 1 Framaks Rewards loyalty point per game",
      "Digital membership card with unique QR code",
      "Free access to tournaments, leagues & official rankings",
    ],
  },
  {
    id: "bronze" as const,
    name: "Bronze",
    price: 3000,
    credits: 120,
    subtitle: "120 monthly game credits",
    priority: "Booking Priority 3",
    featured: false,
    features: [
      "120 monthly games (KSh 25 effective rate)",
      "Standard member booking priority over walk-ins",
      "1 credit deducted per game played",
      "Earn 1 loyalty point on every completed game",
      "Free entry to all tournaments & club leagues",
    ],
  },
  {
    id: "silver" as const,
    name: "Silver",
    price: 4500,
    credits: 180,
    subtitle: "180 monthly game credits",
    priority: "Booking Priority 2",
    featured: false,
    features: [
      "180 monthly games included",
      "Second-highest table reservation priority",
      "Priority tournament & league registration",
      "Earn 1 loyalty point on every completed game",
      "Digital QR card, analytics & M-Pesa renewal",
    ],
  },
  {
    id: "gold" as const,
    name: "Gold",
    price: 6000,
    credits: 250,
    subtitle: "250 monthly game credits",
    priority: "VIP Booking Priority 1",
    featured: true,
    features: [
      "250 monthly games (KSh 24 best rate)",
      "Highest VIP pool table booking priority",
      "Early tournament registration & top seeding access",
      "Premium Gold member club recognition",
      "Full Framaks Rewards loyalty earnings & perks",
    ],
  },
];

const RULES = [
  "All paid membership subscriptions run for 30 days (monthly) and are paid via Safaricom M-Pesa STK Push.",
  "Game credits are allocated automatically after verified M-Pesa payment confirmation (subject to club approval policy).",
  "One completed game deducts exactly 1 credit from each participating paid member.",
  "Unused monthly game credits expire at the end of the subscription period and do not roll over.",
  "Membership credits are strictly personal and cannot be transferred between accounts.",
  "When a paid subscription expires, your account seamlessly continues as a Free Member at KSh 30/game — and your loyalty points never expire.",
];

export default function MembershipPage() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState<"bronze" | "silver" | "gold">("gold");

  const handleSelect = (pkgId: "free" | "bronze" | "silver" | "gold") => {
    if (pkgId === "free") {
      router.push(user ? "/dashboard" : "/register");
      return;
    }
    if (!user) {
      router.push(`/register?plan=${pkgId}`);
      return;
    }
    setSelectedPkg(pkgId);
    setCheckoutOpen(true);
  };

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Framaks Arena Memberships
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Play More. Book First. Pay Seamless via M-Pesa.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#a4aab8]">
            Start free or unlock up to 250 monthly games with Bronze, Silver, or Gold status.
            Every tier includes a digital QR membership card, free competition entry, and
            lifetime Framaks Rewards loyalty points.
          </p>
          {user && (
            <div className="mt-6 inline-flex flex-wrap items-center gap-3 rounded-xl border border-[#d4af37]/30 bg-[#14130e] px-4 py-3 text-xs">
              <span className="text-[#a8aebc]">Your Active Tier:</span>
              <span className="font-bold tracking-wider text-[#e7c866] uppercase">
                {user.membership.package_name}
              </span>
              <span className="text-[#6d7382]">|</span>
              <span className="text-white">
                Remaining Credits:{" "}
                <strong>{user.membership.credits_remaining}</strong>
              </span>
              <Link href="/dashboard" className="font-semibold text-[#d4af37] hover:underline">
                Open Dashboard &rarr;
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Cards Grid */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {PACKAGES.map((pkg) => {
            const isCurrent = user?.membership.package_id === pkg.id;
            return (
              <div
                key={pkg.id}
                className={`surface-card surface-card-hover flex flex-col justify-between rounded-2xl p-6 ${
                  pkg.featured ? "border-[#d4af37]/60 bg-[#15140f]" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-bold tracking-wider text-white uppercase">
                      {pkg.name}
                    </h2>
                    {pkg.featured && <Crown className="h-5 w-5 text-[#d4af37]" />}
                  </div>
                  <p className="mt-1 text-xs font-semibold tracking-wider text-[#d4af37] uppercase">
                    {pkg.priority}
                  </p>

                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold text-white">
                      KSh {pkg.price.toLocaleString()}
                    </span>
                    {pkg.price > 0 && (
                      <span className="text-xs text-[#8f96a6]">/ month</span>
                    )}
                  </div>
                  <div className="mt-2 inline-block rounded bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-[#e7c866]">
                    {pkg.subtitle}
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-[#bcc2cf]">
                    {pkg.features.map((f) => (
                      <li key={f} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#d4af37]" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  id={`select-tier-${pkg.id}`}
                  onClick={() => handleSelect(pkg.id)}
                  className={`mt-8 w-full rounded-xl py-3.5 text-xs font-bold tracking-wider uppercase ${
                    pkg.featured ? "btn-gold" : "btn-ghost"
                  }`}
                >
                  {isCurrent && pkg.id !== "free"
                    ? `Renew ${pkg.name} via M-Pesa`
                    : pkg.id === "free"
                    ? user
                      ? "Go to Dashboard"
                      : "Register Free Account"
                    : `Subscribe ${pkg.name} — M-Pesa`}
                </button>
              </div>
            );
          })}
        </div>

        {/* M-Pesa + Rules Section */}
        <div className="mt-14 grid gap-6 lg:grid-cols-12">
          <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-7">
            <div className="flex items-center gap-2.5">
              <Info className="h-5 w-5 text-[#d4af37]" />
              <h3 className="font-display text-2xl font-bold text-white uppercase">
                Membership &amp; Credit Rules
              </h3>
            </div>
            <ul className="mt-5 space-y-3 text-sm text-[#b2b8c6]">
              {RULES.map((rule) => (
                <li key={rule} className="flex items-start gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d4af37]" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <Smartphone className="h-5 w-5 text-[#4ade80]" />
              <h3 className="font-display text-2xl font-bold text-white uppercase">
                M-Pesa STK Push Flow
              </h3>
            </div>
            <ol className="mt-5 space-y-3 text-sm text-[#b2b8c6]">
              <li>
                <strong className="text-white">1. Choose Package:</strong> Select Bronze, Silver, or Gold.
              </li>
              <li>
                <strong className="text-white">2. Enter M-Pesa Number:</strong> Receive an instant Daraja STK Push prompt on your handset.
              </li>
              <li>
                <strong className="text-white">3. Confirm PIN:</strong> Safaricom notifies our backend callback securely.
              </li>
              <li>
                <strong className="text-white">4. Instant Activation:</strong> Payment receipt is saved and monthly credits unlock automatically.
              </li>
            </ol>
            <div className="mt-6 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0c0d11] p-3.5 text-xs text-[#949aa9]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#d4af37]" />
              <span>All Daraja credentials stay strictly server-side with duplicate transaction protection.</span>
            </div>
          </div>
        </div>
      </section>

      <MpesaCheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        defaultPackageId={selectedPkg}
        defaultPhone={user?.phone || ""}
        onSuccess={() => {
          refresh();
        }}
      />
    </div>
  );
}
