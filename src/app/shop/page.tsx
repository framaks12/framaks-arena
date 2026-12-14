"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Loader2,
  Package,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useSiteConfig } from "@/components/SiteConfigContext";

interface MerchOrder {
  id: string;
  order_code: string;
  customer_name: string;
  size: string;
  custom_back_name: string | null;
  quantity: number;
  total_ksh: number;
  payment_method: string;
  payment_status: string;
  mpesa_receipt_number: string | null;
  fulfillment_status: string;
  created_at: string;
}

const SIZES = ["S", "M", "L", "XL", "XXL"] as const;

export default function ShopPage() {
  const { user } = useAuth();
  const { config } = useSiteConfig();
  const UNIT_PRICE = config.jerseyPriceKsh || 2500;
  const [view, setView] = useState<"front" | "back" | "action">("front");
  const [size, setSize] = useState<(typeof SIZES)[number]>("L");
  const [customBackName, setCustomBackName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"mpesa" | "pay_at_arena">("mpesa");
  const [orders, setOrders] = useState<MerchOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [pendingStk, setPendingStk] = useState<{
    id: string;
    orderCode: string;
    checkoutRequestId: string;
    totalKsh: number;
    phone: string;
    isSimulated: boolean;
    environment?: string;
    customerMessage?: string;
  } | null>(null);
  const [checkingStk, setCheckingStk] = useState(false);
  const [confirmed, setConfirmed] = useState<{
    orderCode: string;
    receipt?: string;
    message: string;
  } | null>(null);

  const loadOrders = useCallback(async () => {
    const res = await fetch("/api/merch", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setOrders(data.orders || []);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (user) {
      setCustomerPhone((prev) => prev || user.phone || "");
      setCustomBackName((prev) => prev || user.nickname || user.full_name.split(" ")[0] || "");
    }
  }, [user]);

  // Automatic real-time polling when live Safaricom Daraja STK Push is dispatched on /shop
  useEffect(() => {
    if (!pendingStk || pendingStk.isSimulated) return;
    let cancelled = false;
    let attempts = 0;

    const timer = setInterval(async () => {
      if (cancelled) return;
      attempts += 1;
      try {
        const res = await fetch(
          `/api/mpesa/status?checkoutRequestId=${encodeURIComponent(pendingStk.checkoutRequestId)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          const p = data.payment;
          if (p?.status === "completed") {
            setConfirmed({
              orderCode: pendingStk.orderCode,
              receipt: p.receipt,
              message: `M-Pesa payment confirmed (Receipt ${p.receipt || "Verified"})! Your Official Pro Jersey (${size}${
                customBackName ? `, Back Print: "${customBackName}"` : ""
              }) is now queued for printing.`,
            });
            setPendingStk(null);
            loadOrders();
            clearInterval(timer);
            return;
          }
          if (p?.status === "failed" || p?.status === "cancelled") {
            setError(p.resultDesc || "M-Pesa payment was cancelled or failed. You can try again.");
            setPendingStk(null);
            clearInterval(timer);
            return;
          }
        }
        if (attempts % 5 === 0) {
          await fetch("/api/mpesa/query", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ checkoutRequestId: pendingStk.checkoutRequestId }),
          });
        }
      } catch {
        // retry silently
      }
      if (attempts >= 30) clearInterval(timer);
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pendingStk, size, customBackName, loadOrders]);

  const totalKsh = UNIT_PRICE * quantity;

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setConfirmed(null);
    setLoading(true);
    try {
      const res = await fetch("/api/merch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          size,
          customBackName,
          quantity,
          customerName: user ? undefined : customerName,
          customerPhone: customerPhone || user?.phone,
          customerEmail: user ? undefined : customerEmail,
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not place jersey order.");
        return;
      }

      if (paymentMethod === "mpesa") {
        setPendingStk({
          id: data.order.id,
          orderCode: data.order.orderCode,
          checkoutRequestId: data.order.checkoutRequestId,
          totalKsh: data.order.totalKsh,
          phone: data.order.phone,
          isSimulated: Boolean(data.order.isSimulated),
          environment: data.order.environment,
          customerMessage: data.order.customerMessage,
        });
      } else {
        setConfirmed({
          orderCode: data.order.orderCode,
          message: `Order ${data.order.orderCode} reserved! Pay KSh ${data.order.totalKsh.toLocaleString()} at the Framaks Arena desk to begin custom printing.`,
        });
        loadOrders();
      }
    } catch {
      setError("Network error while creating jersey order.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyLiveStk = async () => {
    if (!pendingStk) return;
    setCheckingStk(true);
    setError("");
    try {
      const res = await fetch("/api/mpesa/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkoutRequestId: pendingStk.checkoutRequestId }),
      });
      const data = await res.json();
      if (data.payment?.status === "completed") {
        setConfirmed({
          orderCode: pendingStk.orderCode,
          receipt: data.payment.mpesa_receipt_number,
          message: `M-Pesa payment confirmed (Receipt ${data.payment.mpesa_receipt_number || "Verified"})! Your jersey is now queued for printing.`,
        });
        setPendingStk(null);
        loadOrders();
      } else if (data.payment?.status === "failed" || data.payment?.status === "cancelled") {
        setError(data.payment.result_desc || "Payment was cancelled or failed.");
        setPendingStk(null);
      } else {
        setError(data.darajaMessage || "Still waiting for M-Pesa PIN confirmation on your phone.");
      }
    } catch {
      setError("Could not reach Safaricom status query right now.");
    } finally {
      setCheckingStk(false);
    }
  };

  const handleConfirmStk = async (outcome: "success" | "cancelled") => {
    if (!pendingStk) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/merch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm_mpesa",
          orderId: pendingStk.id,
          checkoutRequestId: pendingStk.checkoutRequestId,
          outcome,
        }),
      });
      const data = await res.json();
      if (outcome === "success" && data.ok) {
        setConfirmed({
          orderCode: data.orderCode,
          receipt: data.receipt,
          message: `M-Pesa payment confirmed (Receipt ${data.receipt})! Your Official Pro Jersey (${size}${
            customBackName ? `, Back Print: "${customBackName}"` : ""
          }) is now queued for printing.`,
        });
        setPendingStk(null);
        loadOrders();
      } else {
        setError("M-Pesa transaction was cancelled. You can retry anytime.");
        setPendingStk(null);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.26em] text-[#d4af37] uppercase">
            Official Framaks Arena Apparel
          </p>
          <h1 className="font-display mt-2 text-5xl font-bold tracking-wide text-white uppercase sm:text-6xl">
            Official Club Jersey — KSh {UNIT_PRICE.toLocaleString()}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-[#a4aab8]">
            Represent Framaks Arena on tournament nights. Pro-grade black, gold &amp; emerald
            sublimated pool jersey with complimentary custom player name printing on the back.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Left: Official Jersey Gallery (Front / Back / In-Arena Action) */}
          <div className="space-y-4 lg:col-span-6">
            <div className="surface-card relative overflow-hidden rounded-2xl p-4 sm:p-6">
              <div className="flex items-center justify-between pb-3">
                <span className="rounded bg-[#d4af37] px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#09090b] uppercase">
                  {view === "front"
                    ? "Front View — Play • Challenge • Win"
                    : view === "back"
                    ? "Back View — Custom Player Name"
                    : "Worn Inside Framaks Arena"}
                </span>
                <span className="font-mono-code text-xs font-bold text-[#e7c866]">
                  KSh {UNIT_PRICE.toLocaleString()}
                </span>
              </div>

              <div className="overflow-hidden rounded-xl bg-[#f3f4f6]">
                <img
                  src={
                    view === "front"
                      ? "/images/merch/jersey-front.jpg"
                      : view === "back"
                      ? "/images/merch/jersey-back.jpg"
                      : "/images/tournament-break.jpg"
                  }
                  alt={`Framaks Arena Official Jersey ${view} view`}
                  className={`mx-auto w-full ${
                    view === "action" ? "h-[430px] object-cover" : "h-[430px] object-contain"
                  }`}
                />
              </div>

              {view === "back" && (
                <div className="mt-3 flex items-center justify-between rounded-xl border border-[#d4af37]/30 bg-[#14130d] px-4 py-2.5 text-xs">
                  <span className="text-[#a8aebc]">Your Custom Back Name Print:</span>
                  <span className="font-display text-lg font-bold tracking-wider text-[#e7c866]">
                    {customBackName.trim() || "Frank (Example)"}
                  </span>
                </div>
              )}
            </div>

            {/* Thumbnail Switcher */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { id: "front" as const, label: "Front Design", img: "/images/merch/jersey-front.jpg" },
                { id: "back" as const, label: "Back & Name Print", img: "/images/merch/jersey-back.jpg" },
                { id: "action" as const, label: "In-Arena Look", img: "/images/tournament-break.jpg" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setView(t.id)}
                  className={`overflow-hidden rounded-xl border p-2 text-left transition ${
                    view === t.id
                      ? "border-[#d4af37] bg-[#d4af37]/10"
                      : "border-white/10 bg-[#101116] hover:border-white/25"
                  }`}
                >
                  <img
                    src={t.img}
                    alt={t.label}
                    className="h-20 w-full rounded-lg bg-[#f3f4f6] object-cover"
                  />
                  <div className="mt-1.5 text-center text-[11px] font-semibold text-white">
                    {t.label}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right: Customization & M-Pesa Order Panel */}
          <div className="space-y-6 lg:col-span-6">
            <div className="surface-card rounded-2xl p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl font-bold text-white uppercase">
                    Framaks Arena Pro Jersey
                  </h2>
                  <p className="mt-1 text-xs font-semibold tracking-wider text-[#d4af37] uppercase">
                    Black • Championship Gold • Emerald Trim
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-display text-3xl font-bold text-[#e7c866]">
                    KSh {UNIT_PRICE.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#8f96a6]">Includes custom back name</div>
                </div>
              </div>

              <ul className="mt-5 space-y-2 text-xs text-[#b8becb]">
                {[
                  "Breathable tournament dry-fit sublimated athletic fabric",
                  "Signature FA 8-ball crest, gold sleeve rings & emerald side mesh",
                  "Free personalized player name printed on the back",
                  config.jerseyPickupNote,
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d4af37]" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              {/* Pending M-Pesa Step (Live Daraja Auto-Polling or Sandbox Simulator) */}
              {pendingStk ? (
                <div className="mt-6 space-y-4 rounded-xl border border-[#d4af37]/40 bg-[#12110c] p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wider text-[#4ade80] uppercase">
                      M-Pesa STK Push Dispatched
                    </span>
                    <span className="font-mono-code text-xs text-[#e7c866]">
                      {pendingStk.orderCode}
                    </span>
                  </div>
                  <p className="text-sm text-[#d6d9e2]">
                    {pendingStk.customerMessage ||
                      `Confirm KSh ${pendingStk.totalKsh.toLocaleString()} sent to +${pendingStk.phone} on your phone:`}
                  </p>

                  {pendingStk.isSimulated ? (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <button
                        id="merch-confirm-mpesa-btn"
                        disabled={loading}
                        onClick={() => handleConfirmStk("success")}
                        className="rounded-xl bg-[#1c7c45] py-3 text-xs font-bold text-white uppercase hover:bg-[#229653]"
                      >
                        {loading ? "Verifying..." : "Enter M-Pesa PIN & Pay"}
                      </button>
                      <button
                        disabled={loading}
                        onClick={() => handleConfirmStk("cancelled")}
                        className="btn-ghost rounded-xl py-3 text-xs uppercase"
                      >
                        Cancel Prompt
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3 rounded-lg bg-[#0b130e] p-3 text-xs text-[#c7f2d4]">
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#4ade80]" />
                        <span>
                          Enter your M-Pesa PIN on your handset — this page updates automatically once verified.
                        </span>
                      </div>
                      {error && (
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                          {error}
                        </div>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={checkingStk}
                          onClick={handleVerifyLiveStk}
                          className="btn-gold flex-1 rounded-xl py-2.5 text-xs uppercase"
                        >
                          {checkingStk ? "Verifying..." : "I've Paid — Verify Now"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingStk(null)}
                          className="btn-ghost rounded-xl px-4 py-2.5 text-xs uppercase"
                        >
                          Back
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleOrder} className="mt-6 space-y-4 border-t border-white/[0.08] pt-6">
                  {/* Size Selector */}
                  <div>
                    <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                      Select Size
                    </label>
                    <div className="mt-2 grid grid-cols-5 gap-2">
                      {SIZES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSize(s)}
                          className={`rounded-lg border py-2.5 text-xs font-bold transition ${
                            size === s
                              ? "border-[#d4af37] bg-[#d4af37] text-[#09090b]"
                              : "border-white/10 bg-[#0c0d11] text-white hover:border-white/30"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Back Name + Quantity */}
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                        Custom Name on Back (Free)
                      </label>
                      <input
                        id="merch-back-name"
                        type="text"
                        maxLength={18}
                        value={customBackName}
                        onFocus={() => setView("back")}
                        onChange={(e) => setCustomBackName(e.target.value)}
                        placeholder="e.g. Frank, Sniper, Queen..."
                        className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                        className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  {/* Customer Contact */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {!user && (
                      <div>
                        <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                          Full Name *
                        </label>
                        <input
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Your full name"
                          className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    )}
                    <div className={user ? "sm:col-span-2" : ""}>
                      <label className="text-xs font-semibold tracking-wider text-[#a1a7b5] uppercase">
                        M-Pesa / Contact Phone *
                      </label>
                      <input
                        id="merch-phone-input"
                        required
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="0712 345 678"
                        className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>

                  {/* Payment Option */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("mpesa")}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-bold uppercase ${
                        paymentMethod === "mpesa"
                          ? "border-[#4ade80] bg-[#14261a] text-[#4ade80]"
                          : "border-white/10 bg-[#0c0d11] text-[#a4aab8]"
                      }`}
                    >
                      <Smartphone className="h-4 w-4" />
                      Pay via M-Pesa
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("pay_at_arena")}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-bold uppercase ${
                        paymentMethod === "pay_at_arena"
                          ? "border-[#d4af37] bg-[#d4af37]/15 text-[#e7c866]"
                          : "border-white/10 bg-[#0c0d11] text-[#a4aab8]"
                      }`}
                    >
                      <Package className="h-4 w-4" />
                      Pay at Arena Desk
                    </button>
                  </div>

                  {error && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                      {error}
                    </div>
                  )}

                  {confirmed && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[#4ade80]/30 bg-[#14261a] p-4 text-xs text-[#dcfce7]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4ade80]" />
                      <span>{confirmed.message}</span>
                    </div>
                  )}

                  <button
                    id="merch-order-submit"
                    type="submit"
                    disabled={loading}
                    className="btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm uppercase disabled:opacity-60"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Processing Order...
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="h-4 w-4" />
                        {paymentMethod === "mpesa"
                          ? `Order & Pay KSh ${totalKsh.toLocaleString()} via M-Pesa`
                          : `Reserve Jersey — KSh ${totalKsh.toLocaleString()} at Desk`}
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2 text-[11px] text-[#7c8291]">
                    <ShieldCheck className="h-4 w-4 text-[#d4af37]" />
                    <span>All jersey orders are tracked &amp; confirmed with M-Pesa receipts.</span>
                  </div>
                </form>
              )}
            </div>

            {/* Customer's Order History */}
            {orders.length > 0 && (
              <div className="surface-card rounded-2xl p-6">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#d4af37]" />
                  <h3 className="font-display text-2xl font-bold text-white uppercase">
                    Your Jersey Orders
                  </h3>
                </div>
                <div className="mt-4 space-y-2.5">
                  {orders.slice(0, 5).map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {o.order_code} • Size {o.size} × {o.quantity}
                          {o.custom_back_name ? ` ("${o.custom_back_name}")` : ""}
                        </div>
                        <div className="text-[#888e9e]">
                          KSh {o.total_ksh.toLocaleString()} •{" "}
                          {o.mpesa_receipt_number ? `Receipt ${o.mpesa_receipt_number}` : o.payment_method}
                        </div>
                      </div>
                      <span className="rounded bg-[#d4af37]/15 px-2.5 py-1 text-[10px] font-bold text-[#e7c866] uppercase">
                        {o.fulfillment_status.replaceAll("_", " ")}
                      </span>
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
