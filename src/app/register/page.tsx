"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, QrCode, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";

export default function RegisterPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [form, setForm] = useState({
    fullName: "",
    nickname: "",
    email: "",
    phone: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }
      await refresh();
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error during registration.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#070709] py-16 sm:py-24">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left Benefits */}
        <div className="flex flex-col justify-center lg:col-span-5">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Free Member Registration
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase">
            Claim Your Digital Arena Card
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#a6acb9]">
            Registration is completely free. Start playing at KSh 30 per game right away, or
            upgrade anytime to Bronze, Silver, or Gold via M-Pesa from your Member Dashboard.
          </p>
          <ul className="mt-7 space-y-3 text-sm text-[#c6cbd6]">
            {[
              "Instant unique Member ID & QR check-in card",
              "Earn 1 Framaks Rewards loyalty point per completed game",
              "Redeem 30 lifetime points for 1 free game — never expires",
              "Free registration for all club tournaments & leagues",
              "Online reservation access across all 3 championship tables",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#d4af37]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#101116] p-4 text-xs text-[#9ca2b2]">
            <QrCode className="h-6 w-6 shrink-0 text-[#d4af37]" />
            <span>Your scannable QR card is generated immediately upon sign-up.</span>
          </div>
        </div>

        {/* Right Form */}
        <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-7">
          <h2 className="font-display text-2xl font-bold text-white uppercase">
            Create Your Framaks Arena Account
          </h2>
          <p className="mt-1 text-xs text-[#8f96a6]">
            Already a member?{" "}
            <Link href="/login" className="font-semibold text-[#e7c866] hover:underline">
              Sign in here
            </Link>
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                  Full Name *
                </label>
                <input
                  id="register-fullname"
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="e.g. David Kamau"
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                  Player Nickname (Optional)
                </label>
                <input
                  id="register-nickname"
                  type="text"
                  value={form.nickname}
                  onChange={(e) => setForm({ ...form, nickname: e.target.value })}
                  placeholder="e.g. The Maestro"
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                  Email Address *
                </label>
                <input
                  id="register-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="david@example.com"
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                  Phone / M-Pesa Number *
                </label>
                <input
                  id="register-phone"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="0712 345 678"
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                Password *
              </label>
              <input
                id="register-password"
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Minimum 6 characters"
                className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              id="register-submit-btn"
              type="submit"
              disabled={loading}
              className="btn-gold mt-2 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm uppercase disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating Your Card...
                </>
              ) : (
                "Create Free Member Account"
              )}
            </button>

            <div className="flex items-center gap-2 pt-2 text-[11px] text-[#7c8291]">
              <ShieldCheck className="h-4 w-4 text-[#d4af37]" />
              <span>Your account is protected with encrypted passwords and HttpOnly sessions.</span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
