import Link from "next/link";
import { MapPin, Clock, Phone, Mail, Trophy } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-white/[0.08] bg-[#060608] text-[#9ea3b0]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/images/brand/framaks-icon.jpg"
                alt="Framaks Arena Logo"
                className="h-12 w-12 rounded-xl border border-[#d4af37]/40 object-cover"
              />
              <div>
                <div className="font-display text-2xl font-bold tracking-[0.14em] text-white">
                  FRAMAKS <span className="text-[#d4af37]">ARENA</span>
                </div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#d4af37] uppercase">
                  Born to Break. Built to Win.
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#8b91a0]">
              Nairobi&apos;s premier championship pool club. Three tournament blue-felt
              8-ball tables, M-Pesa monthly memberships, Framaks Rewards loyalty points,
              official jerseys, and verified club rankings.
            </p>
          </div>

          {/* Club Navigation */}
          <div>
            <h3 className="text-xs font-bold tracking-[0.18em] text-white uppercase">
              Club Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/about" className="hover:text-[#e7c866]">About Framaks Arena</Link></li>
              <li><Link href="/membership" className="hover:text-[#e7c866]">Membership Packages</Link></li>
              <li><Link href="/reservations" className="hover:text-[#e7c866]">Reserve a Pool Table</Link></li>
              <li><Link href="/shop" className="hover:text-[#e7c866]">Official Jersey Shop (KSh 2,500)</Link></li>
              <li><Link href="/rewards" className="hover:text-[#e7c866]">Framaks Rewards Programme</Link></li>
            </ul>
          </div>

          {/* Competition */}
          <div>
            <h3 className="text-xs font-bold tracking-[0.18em] text-white uppercase">
              Competitions
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link href="/tournaments" className="hover:text-[#e7c866]">Tournaments &amp; Brackets</Link></li>
              <li><Link href="/leagues" className="hover:text-[#e7c866]">Club Leagues &amp; Standings</Link></li>
              <li><Link href="/players" className="hover:text-[#e7c866]">Player Rankings &amp; Profiles</Link></li>
              <li><Link href="/dashboard" className="hover:text-[#e7c866]">Member Dashboard &amp; QR Card</Link></li>
              <li><Link href="/login" className="hover:text-[#e7c866]">Member &amp; Staff Login</Link></li>
            </ul>
          </div>

          {/* Arena Info */}
          <div>
            <h3 className="text-xs font-bold tracking-[0.18em] text-white uppercase">
              Flagship Arena
            </h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#d4af37]" />
                <span>Woodvale Grove, Westlands, Nairobi (Multi-Branch Ready)</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-[#d4af37]" />
                <span>Open Daily: 10:00 AM – 11:00 PM</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Trophy className="h-4 w-4 shrink-0 text-[#d4af37]" />
                <span>3 Championship 9ft Slate Tables • KSh 30/Game</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#d4af37]" />
                <span>+254 712 880 400</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[#d4af37]" />
                <span>arena@framaks.online</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-white/[0.06] pt-6 text-xs text-[#6d7382] sm:flex-row">
          <p>&copy; {new Date().getFullYear()} Framaks Arena. All rights reserved.</p>
          <p>Safaricom M-Pesa Daraja Integrated • Framaks Rewards: 1 Game = 1 Point • 30 Points = 1 Free Game</p>
        </div>
      </div>
    </footer>
  );
}
