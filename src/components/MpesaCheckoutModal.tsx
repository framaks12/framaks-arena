"use client";

import React, { useState } from "react";
import { Smartphone, CheckCircle2, XCircle, Loader2, ShieldCheck, X } from "lucide-react";

interface MpesaCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  defaultPackageId?: "bronze" | "silver" | "gold";
  defaultPhone?: string;
  onSuccess?: () => void;
}

const PACKAGES = [
  { id: "bronze" as const, name: "Bronze", price: 3000, credits: 120, priority: "Priority 3" },
  { id: "silver" as const, name: "Silver", price: 4500, credits: 180, priority: "Priority 2" },
  { id: "gold" as const, name: "Gold", price: 6000, credits: 250, priority: "Priority 1 (VIP)" },
];

export function MpesaCheckoutModal({
  open,
  onClose,
  defaultPackageId = "gold",
  defaultPhone = "",
  onSuccess,
}: MpesaCheckoutModalProps) {
  const [packageId, setPackageId] = useState<"bronze" | "silver" | "gold">(defaultPackageId);
  const [phone, setPhone] = useState(defaultPhone);
  const [step, setStep] = useState<"form" | "stk_sent" | "success" | "failed">("form");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [stkData, setStkData] = useState<{
    checkoutRequestId: string;
    customerMessage: string;
    isSimulated: boolean;
    environment: string;
  } | null>(null);
  const [resultInfo, setResultInfo] = useState<{
    receipt?: string;
    creditsAllocated?: number;
    membershipStatus?: string;
    message?: string;
  } | null>(null);

  if (!open) return null;

  const selectedPkg = PACKAGES.find((p) => p.id === packageId) || PACKAGES[2];

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/mpesa/stk-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId, phoneNumber: phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send STK Push");
        return;
      }
      setStkData(data);
      setStep("stk_sent");
    } catch {
      setError("Network error while contacting M-Pesa gateway.");
    } finally {
      setLoading(false);
    }
  };

  const handleSimulateCallback = async (outcome: "success" | "cancelled" | "failed") => {
    if (!stkData) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/mpesa/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkoutRequestId: stkData.checkoutRequestId,
          simulateOutcome: outcome,
        }),
      });
      const data = await res.json();
      if (outcome === "success" && data.ok) {
        setResultInfo({
          receipt: data.receipt,
          creditsAllocated: data.creditsAllocated,
          membershipStatus: data.membershipStatus,
        });
        setStep("success");
        onSuccess?.();
      } else {
        setResultInfo({
          message:
            outcome === "cancelled"
              ? "Transaction cancelled on handset (ResultCode 1032)."
              : "Insufficient M-Pesa balance (ResultCode 1).",
        });
        setStep("failed");
      }
    } catch {
      setError("Callback simulation failed.");
    } finally {
      setLoading(false);
    }
  };

  const resetAndClose = () => {
    setStep("form");
    setError("");
    setStkData(null);
    setResultInfo(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="surface-card relative w-full max-w-lg rounded-2xl p-6 sm:p-7">
        <button
          onClick={resetAndClose}
          className="absolute top-4 right-4 rounded-lg p-2 text-[#8e94a4] hover:bg-white/5 hover:text-white"
          aria-label="Close M-Pesa Modal"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1a2e1f] text-[#4ade80]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold tracking-[0.18em] text-[#4ade80] uppercase">
              Safaricom Daraja STK Push
            </p>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white uppercase">
              M-Pesa Membership Checkout
            </h2>
          </div>
        </div>

        {step === "form" && (
          <form onSubmit={handleInitiate} className="mt-6 space-y-5">
            <div>
              <label className="text-xs font-semibold tracking-wider text-[#9fa5b5] uppercase">
                Select Monthly Package
              </label>
              <div className="mt-2.5 grid grid-cols-3 gap-2.5">
                {PACKAGES.map((pkg) => {
                  const active = packageId === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setPackageId(pkg.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-[#d4af37] bg-[#d4af37]/12"
                          : "border-white/10 bg-[#0d0e12] hover:border-white/25"
                      }`}
                    >
                      <div className="text-xs font-bold tracking-wider text-white uppercase">
                        {pkg.name}
                      </div>
                      <div className="mt-1 font-display text-lg font-bold text-[#e7c866]">
                        KSh {pkg.price.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-[#9fa5b5]">{pkg.credits} games</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="mpesa-phone-input"
                className="text-xs font-semibold tracking-wider text-[#9fa5b5] uppercase"
              >
                M-Pesa Phone Number
              </label>
              <input
                id="mpesa-phone-input"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0712 345 678 or 254712345678"
                className="input-dark mt-2 w-full rounded-xl px-4 py-3 text-sm"
              />
              <p className="mt-1.5 text-xs text-[#7c8291]">
                You will receive an instant M-Pesa PIN prompt for{" "}
                <strong className="text-white">
                  KSh {selectedPkg.price.toLocaleString()}
                </strong>{" "}
                ({selectedPkg.credits} monthly game credits).
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              id="mpesa-initiate-btn"
              type="submit"
              disabled={loading}
              className="btn-gold flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm uppercase disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending STK Push...
                </>
              ) : (
                <>Pay KSh {selectedPkg.price.toLocaleString()} via M-Pesa</>
              )}
            </button>

            <div className="flex items-center gap-2 text-[11px] text-[#7c8291]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#d4af37]" />
              <span>
                Server-side verified via Daraja callback. Unused monthly credits expire at cycle end.
              </span>
            </div>
          </form>
        )}

        {step === "stk_sent" && stkData && (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-[#d4af37]/30 bg-[#14151c] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold tracking-wider text-[#e7c866] uppercase">
                  STK Prompt Dispatched
                </span>
                <span className="font-mono-code rounded bg-white/5 px-2 py-0.5 text-[10px] text-[#9fa5b5]">
                  {stkData.environment.toUpperCase()}
                </span>
              </div>
              <p className="mt-2 text-sm text-[#d6d9e2]">{stkData.customerMessage}</p>
              <p className="font-mono-code mt-2 text-[11px] text-[#7c8291]">
                Ref: {stkData.checkoutRequestId}
              </p>
            </div>

            {stkData.isSimulated ? (
              <div className="rounded-xl border border-white/10 bg-[#0b0c10] p-4">
                <p className="text-xs font-bold tracking-wider text-white uppercase">
                  Daraja Sandbox Simulator (Handset Prompt)
                </p>
                <p className="mt-1 text-xs text-[#9fa5b5]">
                  Test the full backend callback verification, receipt recording, and automatic
                  credit allocation right now:
                </p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                  <button
                    id="mpesa-simulate-success"
                    disabled={loading}
                    onClick={() => handleSimulateCallback("success")}
                    className="rounded-lg bg-[#1c7c45] px-3 py-2.5 text-xs font-bold text-white transition hover:bg-[#229653]"
                  >
                    {loading ? "Verifying..." : "Enter PIN & Pay"}
                  </button>
                  <button
                    disabled={loading}
                    onClick={() => handleSimulateCallback("cancelled")}
                    className="rounded-lg border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-[#c5c9d4] hover:bg-white/10"
                  >
                    Cancel Prompt
                  </button>
                  <button
                    disabled={loading}
                    onClick={() => handleSimulateCallback("failed")}
                    className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-red-300 hover:bg-red-500/20"
                  >
                    Insufficient Funds
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-xl bg-white/5 p-4 text-sm text-[#c5c9d4]">
                <Loader2 className="h-5 w-5 animate-spin text-[#d4af37]" />
                <span>Waiting for Safaricom M-Pesa callback confirmation...</span>
              </div>
            )}
          </div>
        )}

        {step === "success" && resultInfo && (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#1a2e1f] text-[#4ade80]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-white uppercase">
                Payment Verified &amp; Recorded
              </h3>
              <p className="mt-1 text-sm text-[#a6acb9]">
                M-Pesa Receipt:{" "}
                <span className="font-mono-code font-bold text-[#e7c866]">
                  {resultInfo.receipt}
                </span>
              </p>
              <p className="mt-2 text-sm text-[#d6d9e2]">
                {resultInfo.membershipStatus === "pending_approval"
                  ? "Your payment is confirmed and queued for Super Admin approval."
                  : `${resultInfo.creditsAllocated} monthly game credits are now active on your ${selectedPkg.name} card!`}
              </p>
            </div>
            <button
              onClick={resetAndClose}
              className="btn-gold w-full rounded-xl py-3 text-sm uppercase"
            >
              Continue to Dashboard
            </button>
          </div>
        )}

        {step === "failed" && (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-500/15 text-red-400">
              <XCircle className="h-8 w-8" />
            </div>
            <div>
              <h3 className="font-display text-2xl font-bold text-white uppercase">
                Payment Not Completed
              </h3>
              <p className="mt-1 text-sm text-[#a6acb9]">{resultInfo?.message}</p>
              <p className="mt-2 text-xs text-[#7c8291]">
                This attempt has been logged in your payment history. No credits were charged.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setStep("form")}
                className="btn-gold flex-1 rounded-xl py-3 text-xs uppercase"
              >
                Try Again
              </button>
              <button
                onClick={resetAndClose}
                className="btn-ghost flex-1 rounded-xl py-3 text-xs uppercase"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
