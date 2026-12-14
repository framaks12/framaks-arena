import Link from "next/link";
import { Award, Building2, Clock, Shield, Target, Trophy } from "lucide-react";
import { getDb } from "@/lib/db";
import { getPublicSiteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default function AboutPage() {
  const db = getDb();
  const site = getPublicSiteConfig();
  const branches = db
    .prepare("SELECT * FROM branches ORDER BY status ASC, name ASC")
    .all() as {
    id: string;
    name: string;
    address: string;
    city: string;
    phone: string;
    opening_time: string;
    closing_time: string;
    status: string;
  }[];

  return (
    <div className="bg-[#070709] pb-20">
      {/* Header */}
      <section className="relative border-b border-white/[0.08] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            About {site.clubName}
          </p>
          <h1 className="font-display mt-3 max-w-3xl text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Elevating Pool Into a True Championship Club Sport
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#a8aebc]">
            Founded on the ethos <strong className="text-white">{site.tagline}</strong>,{" "}
            {site.clubName} blends luxury dark-architectural hospitality with precision billiards
            equipment, transparent digital game management, and verified competitive rankings.
          </p>
        </div>
      </section>

      {/* Visual Story */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-white/10">
            <img
              src="/images/lounge-tables.jpg"
              alt="Framaks Arena championship tables"
              className="h-[380px] w-full object-cover"
            />
          </div>
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-3xl font-bold text-white uppercase">
                Our Vision &amp; Club Standards
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#a6acb9]">
                We built {site.clubName} to give serious cueists and social players a disciplined,
                welcoming arena where every rack matters. Our flagship lounge operates{" "}
                <strong className="text-white">{site.tableCount} championship tournament tables</strong>{" "}
                daily from <strong className="text-white">{site.hoursDisplay}</strong>, with every
                table professionally brushed, leveled, and lit for zero-shadow play.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="surface-card rounded-xl p-4">
                <Target className="h-5 w-5 text-[#d4af37]" />
                <h3 className="font-display mt-2.5 text-lg font-bold text-white uppercase">
                  Transparent Play &amp; Credits
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9298a7]">
                  Walk-in games are KSh {site.walkInGamePrice} per player, while monthly M-Pesa memberships unlock
                  bundled game credits and VIP booking priority.
                </p>
              </div>
              <div className="surface-card rounded-xl p-4">
                <Trophy className="h-5 w-5 text-[#d4af37]" />
                <h3 className="font-display mt-2.5 text-lg font-bold text-white uppercase">
                  Verified Competition
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9298a7]">
                  All club tournaments and leagues are free to enter. Official rankings reflect
                  verified match results — never padded casual counts.
                </p>
              </div>
              <div className="surface-card rounded-xl p-4">
                <Award className="h-5 w-5 text-[#d4af37]" />
                <h3 className="font-display mt-2.5 text-lg font-bold text-white uppercase">
                  Lifetime Loyalty Rewards
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9298a7]">
                  Every registered player earns 1 Framaks Rewards point per completed game. 30
                  points unlock a free game, and points never expire.
                </p>
              </div>
              <div className="surface-card rounded-xl p-4">
                <Shield className="h-5 w-5 text-[#d4af37]" />
                <h3 className="font-display mt-2.5 text-lg font-bold text-white uppercase">
                  Audited Digital Platform
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#9298a7]">
                  Server-verified M-Pesa callbacks, unique member QR cards, and role-based
                  staff operations keep every transaction accurate.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Multi-Branch Footprint */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <div className="surface-card rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-[#d4af37] uppercase">
                Multi-Branch Architecture
              </p>
              <h2 className="font-display mt-1 text-3xl font-bold text-white uppercase">
                Framaks Arena Locations
              </h2>
            </div>
            <Link
              href="/reservations"
              className="btn-gold rounded-lg px-5 py-3 text-xs tracking-wider uppercase"
            >
              Book a Table Today
            </Link>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {branches.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-white/[0.08] bg-[#0c0d11] p-5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-[#d4af37]" />
                    <h3 className="font-display text-xl font-bold text-white uppercase">
                      {b.name}
                    </h3>
                  </div>
                  <span
                    className={`rounded px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                      b.status === "active"
                        ? "bg-[#1a2e1f] text-[#4ade80]"
                        : "bg-[#d4af37]/15 text-[#e7c866]"
                    }`}
                  >
                    {b.status.replace("_", " ")}
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#a6acb9]">{b.address}</p>
                <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#7e8494]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#d4af37]" />
                    {b.opening_time} – {b.closing_time} Daily
                  </span>
                  <span>{b.phone}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
