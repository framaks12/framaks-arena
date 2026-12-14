"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Menu,
  X,
  LogOut,
  Shield,
  LayoutDashboard,
  ClipboardList,
  Award,
  Sun,
  Moon,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { useTheme } from "./ThemeContext";

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/membership", label: "Membership" },
  { href: "/reservations", label: "Book" },
  { href: "/tournaments", label: "Tournaments" },
  { href: "/leagues", label: "Leagues" },
  { href: "/players", label: "Players" },
  { href: "/rewards", label: "Rewards" },
  { href: "/shop", label: "Shop" },
  { href: "/contact", label: "Contact" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    router.push("/");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-[#070709]/92 backdrop-blur-md transition-colors duration-200">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:px-8">
        {/* Brand Emblem */}
        <Link href="/" className="group flex shrink-0 items-center gap-2 whitespace-nowrap">
          <img
            src="/images/brand/framaks-icon.jpg"
            alt="Framaks Arena Official Emblem"
            className="h-9 w-9 shrink-0 rounded-lg border border-[#d4af37]/40 object-cover transition group-hover:border-[#d4af37]"
          />
          <div className="leading-none">
            <div className="font-display text-base font-bold tracking-[0.1em] text-white whitespace-nowrap">
              FRAMAKS <span className="text-[#d4af37]">ARENA</span>
            </div>
            <div className="mt-0.5 hidden text-[9px] font-medium tracking-[0.18em] text-[#8d93a1] uppercase 2xl:block">
              Born to Break. Built to Win.
            </div>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden items-center gap-0 xl:flex" aria-label="Main navigation">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-md px-2 py-1.5 text-[11px] font-semibold tracking-wide whitespace-nowrap uppercase transition ${
                  active
                    ? "bg-white/[0.07] text-[#e7c866]"
                    : "text-[#b6bac6] hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Account / Role Actions + Theme Switcher */}
        <div className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap lg:flex">
          <button
            id="theme-toggle-desktop"
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
            aria-label={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/10 text-[#e7c866] transition hover:border-[#d4af37]/50 hover:bg-white/[0.06]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {user ? (
            <>
              {user.role === "super_admin" && (
                <Link
                  href="/admin"
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold tracking-wide whitespace-nowrap transition ${
                    pathname === "/admin"
                      ? "bg-[#d4af37] text-[#09090b]"
                      : "btn-ghost text-[#e7c866]"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  Admin
                </Link>
              )}
              {(user.role === "pool_attendant" || user.role === "super_admin") && (
                <Link
                  href="/attendant"
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold tracking-wide whitespace-nowrap transition ${
                    pathname === "/attendant"
                      ? "bg-[#d4af37] text-[#09090b]"
                      : "btn-ghost"
                  }`}
                >
                  <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                  Desk
                </Link>
              )}
              <Link
                href="/dashboard"
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold tracking-wide whitespace-nowrap transition ${
                  pathname === "/dashboard"
                    ? "btn-gold"
                    : "btn-ghost"
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                {user.full_name.split(" ")[0]}
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    pathname === "/dashboard"
                      ? "bg-[#09090b]/20 text-[#09090b]"
                      : "bg-[#d4af37]/20 text-[#e7c866]"
                  }`}
                >
                  {user.membership.package_id}
                </span>
              </Link>
              <button
                onClick={handleLogout}
                title="Log out"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/10 text-[#a1a6b3] transition hover:border-white/25 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-md px-3 py-1.5 text-xs font-semibold tracking-wider whitespace-nowrap text-[#d4d7e0] uppercase transition hover:text-white"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="btn-gold rounded-md px-4 py-1.5 text-xs tracking-wider whitespace-nowrap uppercase"
              >
                Join Free
              </Link>
            </>
          )}
        </div>

        {/* Mobile Actions: Theme Toggle + Hamburger */}
        <div className="flex items-center gap-2 xl:hidden">
          <button
            id="theme-toggle-mobile"
            type="button"
            onClick={toggleTheme}
            title={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
            aria-label={theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/12 text-[#e7c866] lg:hidden"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            id="mobile-menu-toggle"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/12 text-white"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-white/[0.08] bg-[#0b0c10] px-4 py-4 xl:hidden">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-md px-3 py-2.5 text-xs font-semibold tracking-wider uppercase ${
                    active ? "bg-[#d4af37]/15 text-[#e7c866]" : "text-[#c4c8d4] hover:bg-white/5"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-4">
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="btn-gold inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs uppercase"
                >
                  <Award className="h-3.5 w-3.5" />
                  My Dashboard
                </Link>
                {(user.role === "pool_attendant" || user.role === "super_admin") && (
                  <Link
                    href="/attendant"
                    onClick={() => setMobileOpen(false)}
                    className="btn-ghost rounded-md px-3.5 py-2 text-xs uppercase"
                  >
                    Attendant Desk
                  </Link>
                )}
                {user.role === "super_admin" && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="btn-ghost rounded-md px-3.5 py-2 text-xs text-[#e7c866] uppercase"
                  >
                    Super Admin
                  </Link>
                )}
                <button
                  onClick={handleLogout}
                  className="ml-auto rounded-md border border-white/15 px-3 py-2 text-xs font-semibold text-[#a1a6b3]"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="btn-ghost flex-1 rounded-md py-2.5 text-center text-xs uppercase"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="btn-gold flex-1 rounded-md py-2.5 text-center text-xs uppercase"
                >
                  Register Free
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
