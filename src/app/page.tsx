import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Crown,
  Gift,
  ShieldCheck,
  Smartphone,
  Trophy,
  Clock,
  Check,
} from "lucide-react";
import { getDb } from "@/lib/db";
import { getPlayerRankings } from "@/lib/rankings";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const db = getDb();
  const tables = db
    .prepare("SELECT * FROM pool_tables ORDER BY table_number ASC")
    .all() as { id: string; table_number: number; name: string; status: string }[];

  const availableCount = tables.filter((t) => t.status === "available").length;
  const upcomingComps = db
    .prepare(
      `SELECT id, name, type, format, status, start_date, prize_description
       FROM competitions
       WHERE status IN ('in_progress', 'registration_open')
       ORDER BY start_date ASC LIMIT 3`
    )
    .all() as {
    id: string;
    name: string;
    type: string;
    format: string;
    status: string;
    start_date: string;
    prize_description: string;
  }[];

  const topPlayers = getPlayerRankings("overall").slice(0, 3);

  const tiers = [
    {
      name: "Free Member",
      price: "KSh 0",
      period: "Forever free",
      games: "KSh 30 / game",
      priority: "Standard Access",
      featured: false,
      perks: [
        "Digital QR membership card",
        "Earn 1 loyalty point per game",
        "Free tournament & league entry",
      ],
    },
    {
      name: "Bronze",
      price: "KSh 3,000",
      period: "/ month",
      games: "120 game credits",
      priority: "Booking Priority 3",
      featured: false,
      perks: [
        "120 monthly games included",
        "Member table booking priority",
        "Full Framaks Rewards earnings",
      ],
    },
    {
      name: "Silver",
      price: "KSh 4,500",
      period: "/ month",
      games: "180 game credits",
      priority: "Booking Priority 2",
      featured: false,
      perks: [
        "180 monthly games included",
        "Second-highest booking priority",
        "Priority tournament registration",
      ],
    },
    {
      name: "Gold",
      price: "KSh 6,000",
      period: "/ month",
      games: "250 game credits",
      priority: "VIP Priority 1",
      featured: true,
      perks: [
        "250 monthly games included",
        "Highest VIP booking priority",
        "Early tournament seeding & recognition",
      ],
    },
  ];

  return (
    <div className="bg-[#070709]">
      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-white/[0.08]">
        <div className="absolute inset-0">
          <img
            src="/images/hero-arena.jpg"
            alt="Framaks Arena luxury championship pool club interior"
            className="h-full w-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070709] via-[#070709]/85 to-[#070709]/45" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070709] via-transparent to-[#070709]/40" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pt-20 pb-20 sm:px-6 lg:px-8 lg:pt-28 lg:pb-28">
          <div className="max-w-3xl animate-fade-up">
            <p className="text-xs font-bold tracking-[0.28em] text-[#d4af37] uppercase">
              Nairobi&apos;s Premier Competitive Pool Club
            </p>
            <h1 className="font-display mt-4 text-5xl leading-[0.95] font-bold tracking-[0.04em] text-white uppercase sm:text-7xl lg:text-[84px]">
              FRAMAKS ARENA
              <span className="mt-1 block text-[#d4af37]">
                BORN TO BREAK. BUILT TO WIN.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-[#c6cad5] sm:text-lg">
              Precision 9-foot tournament slate tables, seamless M-Pesa monthly memberships,
              lifetime Framaks Rewards loyalty points, and verified club championships —
              built under one integrated arena platform.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <Link
                id="hero-join-cta"
                href="/register"
                className="btn-gold inline-flex items-center gap-2 rounded-lg px-7 py-3.5 text-sm tracking-wider uppercase"
              >
                Join Free Membership
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                id="hero-reserve-cta"
                href="/reservations"
                className="btn-ghost inline-flex items-center gap-2 rounded-lg px-7 py-3.5 text-sm tracking-wider uppercase"
              >
                <Calendar className="h-4 w-4 text-[#d4af37]" />
                Reserve a Table
              </Link>
              <Link
                href="/membership"
                className="px-4 py-3 text-sm font-semibold text-[#d4af37] underline-offset-4 hover:underline"
              >
                View Monthly Packages
              </Link>
            </div>
          </div>

          {/* Live Club Operational Telemetry Strip */}
          <div className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="surface-card rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#8f96a6]">
                <span className="font-semibold tracking-wider uppercase">Arena Tables</span>
                <Clock className="h-4 w-4 text-[#d4af37]" />
              </div>
              <div className="font-display mt-1.5 text-2xl font-bold text-white">
                {availableCount} of {tables.length} Open Now
              </div>
              <p className="mt-0.5 text-xs text-[#8f96a6]">Open Daily • 10:00 AM – 11:00 PM</p>
            </div>

            <div className="surface-card rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#8f96a6]">
                <span className="font-semibold tracking-wider uppercase">Walk-in &amp; Free Rate</span>
                <Smartphone className="h-4 w-4 text-[#d4af37]" />
              </div>
              <div className="font-display mt-1.5 text-2xl font-bold text-white">
                KSh 30 <span className="text-base font-normal text-[#9ea3b0]">/ game</span>
              </div>
              <p className="mt-0.5 text-xs text-[#8f96a6]">Instant M-Pesa STK Push memberships</p>
            </div>

            <div className="surface-card rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#8f96a6]">
                <span className="font-semibold tracking-wider uppercase">Framaks Rewards</span>
                <Gift className="h-4 w-4 text-[#d4af37]" />
              </div>
              <div className="font-display mt-1.5 text-2xl font-bold text-white">
                30 Pts = 1 Free Game
              </div>
              <p className="mt-0.5 text-xs text-[#8f96a6]">1 pt per game • Points never expire</p>
            </div>

            <div className="surface-card rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-[#8f96a6]">
                <span className="font-semibold tracking-wider uppercase">Competitions</span>
                <Trophy className="h-4 w-4 text-[#d4af37]" />
              </div>
              <div className="font-display mt-1.5 text-2xl font-bold text-white">
                Free Club Entry
              </div>
              <p className="mt-0.5 text-xs text-[#8f96a6]">Weekly, Monthly &amp; Premier League</p>
            </div>
          </div>
        </div>
      </section>

      {/* THE ARENA EXPERIENCE */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-white/10">
              <img
                src="/images/lounge-tables.jpg"
                alt="Framaks Arena three championship slate tables"
                className="h-[360px] w-full object-cover sm:h-[430px]"
              />
            </div>
          </div>
          <div className="lg:col-span-6">
            <p className="text-xs font-bold tracking-[0.24em] text-[#d4af37] uppercase">
              Three Championship Tables • Zero Compromise
            </p>
            <h2 className="font-display mt-3 text-4xl font-bold tracking-wide text-white uppercase sm:text-5xl">
              Crafted for Serious Cueists &amp; Modern Club Culture
            </h2>
            <p className="mt-4 text-base leading-relaxed text-[#a8aebc]">
              Framaks Arena isn&apos;t a casual back-room pool joint. Every session runs on
              precision-leveled 9-foot tournament slate tables under glare-free architectural
              lighting, backed by QR member check-in, automatic credit tracking, and priority
              online booking.
            </p>

            <div className="mt-7 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.08] bg-[#101116] p-4">
                <h3 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                  Priority Table Booking
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#959bab]">
                  Reserve any of our 3 tables between 10:00 AM and 11:00 PM with tiered priority
                  (Gold, Silver, Bronze, then Guests). Zero credits deducted until you play.
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#101116] p-4">
                <h3 className="font-display text-lg font-bold tracking-wide text-white uppercase">
                  Digital QR Member Card
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#959bab]">
                  Scan in at the Pool Attendant desk to verify credits, complete games, and
                  automatically collect loyalty points without paper slips.
                </p>
              </div>
            </div>

            <div className="mt-7 flex items-center gap-4">
              <Link
                href="/about"
                className="btn-ghost inline-flex items-center gap-2 rounded-lg px-5 py-3 text-xs tracking-wider uppercase"
              >
                Explore Club Story
                <ArrowRight className="h-3.5 w-3.5 text-[#d4af37]" />
              </Link>
              <Link
                href="/reservations"
                className="text-xs font-bold tracking-wider text-[#d4af37] uppercase hover:underline"
              >
                Check Live Table Availability &rarr;
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* MEMBERSHIP PACKAGES */}
      <section className="border-y border-white/[0.07] bg-[#0c0d11] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold tracking-[0.24em] text-[#d4af37] uppercase">
                Monthly Subscriptions via M-Pesa
              </p>
              <h2 className="font-display mt-2 text-4xl font-bold tracking-wide text-white uppercase sm:text-5xl">
                Choose Your Club Tier
              </h2>
            </div>
            <Link
              href="/membership"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#e7c866] hover:underline"
            >
              Compare Full Rules &amp; Subscribe <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {tiers.map((tier) => (
              <div
                key={tier.name}
                className={`surface-card surface-card-hover flex flex-col justify-between rounded-2xl p-6 ${
                  tier.featured ? "border-[#d4af37]/50 bg-[#151410]" : ""
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-2xl font-bold tracking-wider text-white uppercase">
                      {tier.name}
                    </h3>
                    {tier.featured && <Crown className="h-5 w-5 text-[#d4af37]" />}
                  </div>
                  <p className="mt-1 text-xs font-semibold tracking-wider text-[#d4af37] uppercase">
                    {tier.priority}
                  </p>
                  <div className="mt-5 flex items-baseline gap-1.5">
                    <span className="font-display text-4xl font-bold text-white">
                      {tier.price}
                    </span>
                    <span className="text-xs text-[#8f96a6]">{tier.period}</span>
                  </div>
                  <div className="mt-2 inline-block rounded bg-white/[0.06] px-2.5 py-1 text-xs font-semibold text-[#e7c866]">
                    {tier.games}
                  </div>
                  <ul className="mt-6 space-y-2.5 text-sm text-[#b8becb]">
                    {tier.perks.map((perk) => (
                      <li key={perk} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#d4af37]" />
                        <span>{perk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={tier.name === "Free Member" ? "/register" : "/membership"}
                  className={`mt-7 block rounded-lg py-3 text-center text-xs font-bold tracking-wider uppercase ${
                    tier.featured ? "btn-gold" : "btn-ghost"
                  }`}
                >
                  {tier.name === "Free Member" ? "Register Free" : `Select ${tier.name}`}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* COMPETITIONS & LIVE LEADERBOARD */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Tournament Feature */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-2xl border border-white/10">
              <img
                src="/images/tournament-break.jpg"
                alt="Framaks Arena championship break shot"
                className="h-72 w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090c] via-[#09090c]/40 to-transparent" />
              <div className="absolute bottom-5 left-6 right-6">
                <p className="text-xs font-bold tracking-[0.22em] text-[#d4af37] uppercase">
                  Free-Entry Arena Competitions
                </p>
                <h2 className="font-display mt-1 text-3xl font-bold tracking-wide text-white uppercase sm:text-4xl">
                  Tournaments, Brackets &amp; Premier League
                </h2>
              </div>
            </div>

            <div className="mt-5 grid gap-3.5 sm:grid-cols-3">
              {upcomingComps.map((c) => (
                <Link
                  key={c.id}
                  href={c.type === "league" ? "/leagues" : "/tournaments"}
                  className="surface-card surface-card-hover rounded-xl p-4"
                >
                  <span className="text-[10px] font-bold tracking-widest text-[#d4af37] uppercase">
                    {c.status.replace("_", " ")} • Free Entry
                  </span>
                  <h3 className="font-display mt-1.5 text-lg font-bold text-white uppercase">
                    {c.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[#949aa9]">
                    {c.prize_description}
                  </p>
                </Link>
              ))}
            </div>
          </div>

          {/* Top 3 Verified Leaderboard */}
          <div className="surface-card flex flex-col justify-between rounded-2xl p-6 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold tracking-[0.2em] text-[#d4af37] uppercase">
                    Verified Competition Rankings
                  </p>
                  <h3 className="font-display mt-1 text-3xl font-bold text-white uppercase">
                    Top 3 Arena Players
                  </h3>
                </div>
                <Trophy className="h-7 w-7 text-[#d4af37]" />
              </div>

              <div className="mt-6 space-y-3">
                {topPlayers.map((p) => (
                  <Link
                    key={p.userId}
                    href={`/players?player=${p.userId}`}
                    className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0c0d11] p-4 transition hover:border-[#d4af37]/40"
                  >
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`font-display flex h-10 w-10 items-center justify-center rounded-lg text-xl font-bold ${
                          p.rank === 1
                            ? "bg-[#d4af37] text-[#09090b]"
                            : p.rank === 2
                            ? "bg-[#c0c8d2] text-[#09090b]"
                            : "bg-[#cd7f32] text-[#09090b]"
                        }`}
                      >
                        #{p.rank}
                      </div>
                      <div>
                        <div className="font-semibold text-white">{p.fullName}</div>
                        <div className="text-xs text-[#8e94a4]">
                          {p.nickname ? `"${p.nickname}" • ` : ""}
                          {p.wins}W – {p.losses}L ({p.winPercentage}%)
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono-code text-sm font-bold text-[#e7c866]">
                        {p.rankingPoints} pts
                      </div>
                      <div className="text-[10px] tracking-wider text-[#7f8595] uppercase">
                        {p.tierName}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-white/[0.07] pt-5">
              <span className="text-xs text-[#8f96a6]">
                Rankings update from verified match results only
              </span>
              <Link
                href="/players"
                className="text-xs font-bold tracking-wider text-[#d4af37] uppercase hover:underline"
              >
                Full Standings &rarr;
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* OFFICIAL FRAMAKS ARENA MERCHANDISE (KSh 2,500) */}
      <section className="border-t border-white/[0.08] bg-[#0a0b0f] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
                Official Club Merchandise
              </p>
              <h2 className="font-display mt-2 text-4xl font-bold tracking-wide text-white uppercase sm:text-5xl">
                Wear the Arena Colors — KSh 2,500
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#a6acb9]">
                Step up to the break in the official <strong className="text-white">Framaks Arena Pro Jersey</strong>.
                Crafted in breathable tournament dry-fit fabric with our black, championship
                gold &amp; emerald colorway — complete with complimentary custom player name
                printing on the back.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  id="home-shop-jersey-cta"
                  href="/shop"
                  className="btn-gold inline-flex items-center gap-2 rounded-lg px-6 py-3.5 text-xs tracking-wider uppercase"
                >
                  Order Official Jersey — KSh 2,500
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <span className="text-xs text-[#8f96a6]">
                  Sizes S–XXL • Pay via M-Pesa or Arena Desk
                </span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              <Link
                href="/shop"
                className="surface-card surface-card-hover group overflow-hidden rounded-2xl p-4"
              >
                <div className="overflow-hidden rounded-xl bg-[#f3f4f6]">
                  <img
                    src="/images/merch/jersey-front.jpg"
                    alt="Framaks Arena Official Pro Jersey Front"
                    className="h-72 w-full object-contain transition duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-white uppercase">Front — Play • Challenge • Win</span>
                  <span className="font-mono-code font-bold text-[#e7c866]">KSh 2,500</span>
                </div>
              </Link>

              <Link
                href="/shop"
                className="surface-card surface-card-hover group overflow-hidden rounded-2xl p-4"
              >
                <div className="overflow-hidden rounded-xl bg-[#f3f4f6]">
                  <img
                    src="/images/merch/jersey-back.jpg"
                    alt="Framaks Arena Official Pro Jersey Back Custom Name"
                    className="h-72 w-full object-contain transition duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-white uppercase">Back — Custom Name Print</span>
                  <span className="text-[#4ade80] font-semibold">Included Free</span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* FRAMAKS REWARDS CALLOUT */}
      <section className="border-t border-white/[0.08] bg-[#0c0d11] py-16">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
              Framaks Rewards • Play. Earn. Redeem.
            </p>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-wide text-white uppercase sm:text-4xl">
              Every Verified Game Earns 1 Lifetime Loyalty Point
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#a1a7b5]">
              Whether you play on Bronze, Silver, Gold credits or pay KSh 30 per game as a
              Free Member, every completed rack adds 1 point to your balance. Redeem 30
              points anytime for a free game — and your points never expire.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/rewards"
              className="btn-gold rounded-lg px-6 py-3.5 text-xs tracking-wider uppercase"
            >
              Explore Framaks Rewards
            </Link>
            <Link
              href="/login"
              className="btn-ghost inline-flex items-center gap-2 rounded-lg px-6 py-3.5 text-xs tracking-wider uppercase"
            >
              <ShieldCheck className="h-4 w-4 text-[#d4af37]" />
              Member / Staff Portal
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
