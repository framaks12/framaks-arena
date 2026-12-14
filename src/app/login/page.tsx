"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Shield, UserCheck, ClipboardList, Crown } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

const DEMO_ACCOUNTS = [
  {
    label: "Gold Member (#1 Ranked)",
    identifier: "brian@framaks.online",
    pass: "Member@2026!",
    desc: "194 credits, 38 loyalty pts, QR card",
    icon: Crown,
  },
  {
    label: "Free Member (34 Loyalty Pts)",
    identifier: "collins@framaks.online",
    pass: "Member@2026!",
    desc: "Ready to redeem 30 pts for a free game",
    icon: UserCheck,
  },
  {
    label: "Pool Attendant Desk",
    identifier: "attendant@framaks.online",
    pass: "Staff@2026!",
    desc: "QR check-in, game recording, 3 tables",
    icon: ClipboardList,
  },
  {
    label: "Super Admin Portal",
    identifier: "admin@framaks.online",
    pass: "Admin@2026!",
    desc: "Financials, M-Pesa, settings & audit logs",
    icon: Shield,
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submitLogin = async (idVal: string, passVal: string) => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: idVal, password: passVal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed.");
        return;
      }
      await refresh();
      router.push(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Network error during login.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitLogin(identifier, password);
  };

  return (
    <div className="bg-[#070709] py-16 sm:py-24">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Login Form */}
        <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-7">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d4af37]/15 text-[#d4af37]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold tracking-[0.22em] text-[#d4af37] uppercase">
                Member &amp; Staff Portal
              </p>
              <h1 className="font-display text-3xl font-bold text-white uppercase">
                Sign In to Framaks Arena
              </h1>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                Email, Phone, or Member Code
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="email@framaks.online or FA-2026-0001"
                className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              id="login-submit-btn"
              type="submit"
              disabled={loading}
              className="btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm uppercase disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                "Sign In"
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#8f96a6]">
            New to Framaks Arena?{" "}
            <Link href="/register" className="font-semibold text-[#e7c866] hover:underline">
              Create your free member account
            </Link>
          </p>
        </div>

        {/* Instant Demo Role Access */}
        <div className="surface-card rounded-2xl p-6 lg:col-span-5">
          <p className="text-xs font-bold tracking-[0.2em] text-[#d4af37] uppercase">
            Quick Demo Access
          </p>
          <h2 className="font-display mt-1 text-2xl font-bold text-white uppercase">
            Test Every Role Instantly
          </h2>
          <p className="mt-1.5 text-xs text-[#9197a6]">
            Click any seeded club account below to explore the Member Dashboard, Pool
            Attendant Operations Desk, or Super Admin Portal:
          </p>

          <div className="mt-5 space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => {
              const Icon = acc.icon;
              return (
                <button
                  key={acc.identifier}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setIdentifier(acc.identifier);
                    setPassword(acc.pass);
                    submitLogin(acc.identifier, acc.pass);
                  }}
                  className="flex w-full items-start gap-3 rounded-xl border border-white/[0.08] bg-[#0c0d11] p-3.5 text-left transition hover:border-[#d4af37]/50 hover:bg-[#14151c]"
                >
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#d4af37]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white">{acc.label}</div>
                    <div className="truncate text-[11px] text-[#8d93a3]">{acc.desc}</div>
                    <div className="font-mono-code mt-1 text-[10px] text-[#d4af37]/90">
                      {acc.identifier}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
