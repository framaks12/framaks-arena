"use client";

import React, { useState } from "react";
import { MapPin, Phone, Mail, Clock, Send, CheckCircle2, Loader2 } from "lucide-react";
import { useSiteConfig } from "@/components/SiteConfigContext";

export default function ContactPage() {
  const { config } = useSiteConfig();
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send message.");
        return;
      }
      setSent(true);
      setForm({ name: "", email: "", phone: "", subject: "", message: "" });
    } catch {
      setError("Network error while sending message.");
    } finally {
      setLoading(false);
    }
  };

  const socials = [
    config.instagram ? `Instagram ${config.instagram}` : null,
    config.twitter ? `X / Twitter ${config.twitter}` : null,
    config.tiktok ? `TikTok ${config.tiktok}` : null,
    config.youtube ? `YouTube ${config.youtube}` : null,
  ].filter(Boolean) as string[];

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Contact {config.clubName}
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Visit the Arena or Reach Our Team
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#a4aab8]">
            Questions about Bronze, Silver, or Gold memberships, group bookings, official
            jerseys, corporate tournaments, or branch partnerships? Get in touch directly.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Contact Details (Live from Super Admin Settings) */}
          <div className="space-y-5 lg:col-span-5">
            <div className="surface-card rounded-2xl p-6">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Flagship Club Details
              </h2>
              <ul className="mt-5 space-y-4 text-sm text-[#b4bac8]">
                <li className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#d4af37]" />
                  <div>
                    <div className="font-semibold text-white">{config.flagshipName}</div>
                    <div>{config.address}</div>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#d4af37]" />
                  <div>
                    <div className="font-semibold text-white">Operating Hours</div>
                    <div>Monday – Sunday: {config.hoursDisplay}</div>
                    <div className="text-xs text-[#8f96a6]">
                      {config.tableCount} Championship Tables • KSh {config.walkInGamePrice}/game
                    </div>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#d4af37]" />
                  <div>
                    <div className="font-semibold text-white">Phone &amp; WhatsApp Desk</div>
                    <div>{config.phone}</div>
                    {config.whatsapp && config.whatsapp !== config.phone && (
                      <div className="text-xs text-[#8f96a6]">WhatsApp: {config.whatsapp}</div>
                    )}
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#d4af37]" />
                  <div>
                    <div className="font-semibold text-white">Email</div>
                    <div>{config.email}</div>
                  </div>
                </li>
              </ul>
            </div>

            <div className="surface-card rounded-2xl p-6">
              <h3 className="font-display text-xl font-bold text-white uppercase">
                Follow {config.clubName}
              </h3>
              <p className="mt-1.5 text-xs text-[#949aa9]">
                Match highlights, tournament brackets, and Player of the Month spotlights:
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {socials.map((social) => (
                  <span
                    key={social}
                    className="rounded-lg border border-white/10 bg-[#0d0e12] px-3 py-1.5 text-xs font-medium text-[#d2d6e0]"
                  >
                    {social}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-white uppercase">
              Send Us a Message
            </h2>

            {sent ? (
              <div className="mt-6 rounded-2xl border border-[#4ade80]/30 bg-[#14261a] p-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#4ade80]" />
                <h3 className="font-display mt-3 text-2xl font-bold text-white uppercase">
                  Inquiry Received
                </h3>
                <p className="mt-1 text-sm text-[#c7f2d4]">
                  Thank you for contacting {config.clubName}. Our club team will respond shortly.
                </p>
                <button
                  onClick={() => setSent(false)}
                  className="btn-gold mt-5 rounded-lg px-6 py-2.5 text-xs uppercase"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Your name"
                      className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="you@example.com"
                      className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="0712 345 678"
                      className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                      Subject *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                      placeholder="Membership, booking, or tournament inquiry"
                      className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                    Message *
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    placeholder="How can we help you?"
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                  />
                </div>

                {error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-gold inline-flex items-center gap-2 rounded-xl px-7 py-3.5 text-xs uppercase disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Send Message
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
