"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Info,
  Loader2,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useSiteConfig } from "@/components/SiteConfigContext";

interface PoolTable {
  id: string;
  table_number: number;
  name: string;
  table_type: string;
  status: string;
}

interface Slot {
  start: string;
  end: string;
  label: string;
}

interface Reservation {
  id: string;
  table_id: string;
  table_number: number;
  table_name: string;
  guest_name: string;
  booking_date: string;
  start_time: string;
  end_time: string;
  priority_tier: string;
  status: string;
  notes: string | null;
}

export default function ReservationsPage() {
  const { user } = useAuth();
  const { config } = useSiteConfig();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [tables, setTables] = useState<PoolTable[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [dayReservations, setDayReservations] = useState<Reservation[]>([]);
  const [myReservations, setMyReservations] = useState<Reservation[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<string>("");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const fetchSchedule = useCallback(async (targetDate: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/reservations?date=${targetDate}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables || []);
        setSlots(data.slots || []);
        setDayReservations(data.dayReservations || []);
        setMyReservations(data.myReservations || []);
        setSelectedTable((prev) => prev || data.tables?.[0]?.id || "");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedule(date);
  }, [date, fetchSchedule]);

  const isBooked = (tableId: string, startTime: string) =>
    dayReservations.find(
      (r) =>
        r.table_id === tableId &&
        r.start_time === startTime &&
        (r.status === "confirmed" || r.status === "checked_in")
    );

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    if (!selectedTable || !selectedSlot) {
      setError("Please select a pool table and an available hourly time slot.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: selectedTable,
          bookingDate: date,
          startTime: selectedSlot,
          guestName: user ? undefined : guestName,
          guestPhone: user ? undefined : guestPhone,
          guestEmail: user ? undefined : guestEmail,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not complete reservation.");
        return;
      }
      setSuccessMsg(
        `Confirmed! Table ${data.reservation.tableNumber} reserved for ${date} (${data.reservation.startTime}–${data.reservation.endTime}) with ${data.reservation.priorityTier.toUpperCase()} priority.`
      );
      setSelectedSlot("");
      setNotes("");
      fetchSchedule(date);
    } catch {
      setError("Network error while booking table.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (reservationId: string) => {
    const res = await fetch("/api/reservations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId, status: "cancelled" }),
    });
    if (res.ok) {
      fetchSchedule(date);
    }
  };

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Online Pool Table Reservations
          </p>
          <h1 className="font-display mt-3 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Reserve Your Championship Table
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#a4aab8]">
            Open to both members and guests daily ({config.hoursDisplay}) across our{" "}
            <strong className="text-white">{config.tableCount} championship slate tables</strong>.
            Priority ranking applies: Gold &gt; Silver &gt; Bronze &gt; Free &gt; Non-Members.
          </p>

          <div className="mt-6 inline-flex items-center gap-2.5 rounded-xl border border-[#d4af37]/30 bg-[#14130d] px-4 py-2.5 text-xs text-[#e7c866]">
            <Info className="h-4 w-4 shrink-0" />
            <span>
              Reserving a table does NOT deduct any game credit. Credits or KSh{" "}
              {config.walkInGamePrice} fees apply only when a game is completed and recorded at the
              arena.
            </span>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left: Table & Slot Matrix */}
          <div className="space-y-6 lg:col-span-8">
            {/* Date Picker & Table Selector */}
            <div className="surface-card rounded-2xl p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    1. Choose Date &amp; Table
                  </h2>
                  <p className="text-xs text-[#8f96a6]">
                    1-hour slots • Free cancellation up to {config.cancellationWindowHours} hours
                    before start • No deposit required
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#d4af37]" />
                  <input
                    id="reservation-date-input"
                    type="date"
                    value={date}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => {
                      setDate(e.target.value);
                      setSelectedSlot("");
                    }}
                    className="input-dark rounded-lg px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                {tables.map((t) => {
                  const active = selectedTable === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTable(t.id);
                        setSelectedSlot("");
                      }}
                      className={`rounded-xl border p-4 text-left transition ${
                        active
                          ? "border-[#d4af37] bg-[#d4af37]/12"
                          : "border-white/10 bg-[#0c0d11] hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xl font-bold text-white uppercase">
                          Table {t.table_number}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            t.status === "available"
                              ? "bg-[#1a2e1f] text-[#4ade80]"
                              : t.status === "occupied"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-white/10 text-[#c4c8d4]"
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-medium text-[#d4af37]">
                        {t.name.replace(`Table ${t.table_number} — `, "")}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#7c8291]">{t.table_type}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hourly Time Slots Grid */}
            <div className="surface-card rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  2. Select Available Time Slot
                </h2>
                <span className="flex items-center gap-1.5 text-xs text-[#9fa5b5]">
                  <Clock className="h-3.5 w-3.5 text-[#d4af37]" />
                  {config.hoursDisplay}
                </span>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-12 text-sm text-[#8f96a6]">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#d4af37]" />
                  Checking live table schedule...
                </div>
              ) : (
                <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {slots.map((slot) => {
                    const booking = isBooked(selectedTable, slot.start);
                    const isSelected = selectedSlot === slot.start;
                    return (
                      <button
                        key={slot.start}
                        type="button"
                        disabled={Boolean(booking)}
                        onClick={() => setSelectedSlot(slot.start)}
                        className={`rounded-xl border p-3 text-left transition ${
                          booking
                            ? "cursor-not-allowed border-white/[0.05] bg-[#0a0b0e] opacity-55"
                            : isSelected
                            ? "border-[#d4af37] bg-[#d4af37] text-[#09090b]"
                            : "border-white/10 bg-[#0d0e13] text-white hover:border-[#d4af37]/50"
                        }`}
                      >
                        <div className="text-xs font-bold">{slot.label}</div>
                        <div
                          className={`mt-1 text-[10px] font-semibold uppercase ${
                            booking
                              ? "text-red-400"
                              : isSelected
                              ? "text-[#09090b]/80"
                              : "text-[#4ade80]"
                          }`}
                        >
                          {booking ? `Booked (${booking.priority_tier})` : "Available"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Confirm Booking Form */}
          <div className="space-y-6 lg:col-span-4">
            <div className="surface-card rounded-2xl p-6">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                3. Confirm Reservation
              </h2>

              {user ? (
                <div className="mt-4 rounded-xl border border-[#d4af37]/30 bg-[#13120d] p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#e7c866] uppercase">
                    <Crown className="h-4 w-4" />
                    {user.membership.package_name} Priority Applied
                  </div>
                  <div className="mt-1 text-sm font-semibold text-white">{user.full_name}</div>
                  <div className="text-xs text-[#9ca2b2]">{user.phone}</div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#969cac]">
                  Booking as a non-member guest. Members receive higher booking priority.
                </p>
              )}

              <form onSubmit={handleBook} className="mt-5 space-y-4">
                {!user && (
                  <>
                    <div>
                      <label className="text-xs font-semibold tracking-wider text-[#9fa5b5] uppercase">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Your full name"
                        className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold tracking-wider text-[#9fa5b5] uppercase">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="0712 345 678"
                        className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold tracking-wider text-[#9fa5b5] uppercase">
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder="guest@example.com"
                        className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="text-xs font-semibold tracking-wider text-[#9fa5b5] uppercase">
                    Session Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. League practice or 2 players"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3.5 text-xs text-[#a6acb9]">
                  <div className="flex justify-between">
                    <span>Date:</span>
                    <span className="font-semibold text-white">{date}</span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>Selected Table:</span>
                    <span className="font-semibold text-white">
                      {tables.find((t) => t.id === selectedTable)?.name || "—"}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span>Time Slot:</span>
                    <span className="font-semibold text-[#e7c866]">
                      {slots.find((s) => s.start === selectedSlot)?.label || "Select a slot"}
                    </span>
                  </div>
                </div>

                {error && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                    {error}
                  </div>
                )}

                {successMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#4ade80]/30 bg-[#14261a] p-3 text-xs text-[#dcfce7]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4ade80]" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <button
                  id="confirm-reservation-btn"
                  type="submit"
                  disabled={submitting || !selectedSlot}
                  className="btn-gold w-full rounded-xl py-3.5 text-xs uppercase disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {submitting ? "Confirming Booking..." : "Confirm Table Reservation"}
                </button>
              </form>
            </div>

            {/* User's Reservations */}
            {user && myReservations.length > 0 && (
              <div className="surface-card rounded-2xl p-5">
                <h3 className="font-display text-xl font-bold text-white uppercase">
                  Your Reservations
                </h3>
                <div className="mt-4 space-y-2.5">
                  {myReservations.slice(0, 6).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#0b0c10] p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          Table {r.table_number} • {r.booking_date}
                        </div>
                        <div className="text-[#8e94a4]">
                          {r.start_time}–{r.end_time} •{" "}
                          <span className="uppercase">{r.status}</span>
                        </div>
                      </div>
                      {r.status === "confirmed" && (
                        <button
                          onClick={() => handleCancel(r.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-500/30 px-2.5 py-1 text-[11px] font-semibold text-red-300 hover:bg-red-500/15"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
