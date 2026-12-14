"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Smartphone, CheckCircle2, XCircle, Loader2, ShieldCheck, RefreshCw, X } from "lucide-react";
import { useSiteConfig } from "./SiteConfigContext";

interface MpesaCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  defaultPackageId?: "bronze" | "silver" | "gold";
  defaultPhone?: string;
  onSuccess?: () => void;
}

export function MpesaCheckoutModal({
  open,
  onClose,
  defaultPackageId = "gold",
  defaultPhone = "",
  onSuccess,
}: MpesaCheckoutModalProps) {
  const { config } = useSiteConfig();
  const PACKAGES = config.packages
    .filter((p): p is typeof p & { id: "bronze" | "silver" | "gold" } => p.id !== "free")
    .map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price_ksh,
      credits: p.monthly_credits,
      priority: p.id === "gold" ? "Priority 1 (VIP)" : p.id === "silver" ? "Priority 2" : "Priority 3",
    }));

  const [packageId, setPackageId] = useState<"bronze" | "silver" | "gold">(defaultPackageId);
  const [phone, setPhone] = useState(defaultPhone);
  const [step, setStep] = useState<"form" | "stk_sent" | "success" | "failed">("form");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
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

  const selectedPkg = PACKAGES.find((p) => p.id === packageId) || PACKAGES[PACKAGES.length - 1];

  const applyPaymentStatus = useCallback(
    (payment: {
      status?: string;
      receipt?: string | null;
      creditsAllocated?: number | null;
      membershipStatus?: string | null;
      resultDesc?: string | null;
    }) => {
      if (payment.status === "completed") {
        setResultInfo({
          receipt: payment.receipt || undefined,
          creditsAllocated: payment.creditsAllocated ?? selectedPkg.credits,
          membershipStatus: payment.membershipStatus || "active",
        });
        setStep("success");
        onSuccess?.();
        return true;
      }
      if (payment.status === "failed" || payment.status === "cancelled") {
        setResultInfo({
          message:
            payment.resultDesc ||
            (payment.status === "cancelled"
              ? "Transaction cancelled on your handset."
              : "M-Pesa payment could not be completed."),
        });
        setStep("failed");
        return true;
      }
      return false;
    },
    [onSuccess, selectedPkg.credits]
  );

  // Real-time automatic status polling for live Safaricom Daraja STK Push
  useEffect(() => {
    if (!open || step !== "stk_sent" || !stkData || stkData.isSimulated) return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 30; // ~90 seconds

    const timer = setInterval(async () => {
      if (cancelled) return;
      attempts += 1;
      try {
        const res = await fetch(
          `/api/mpesa/status?checkoutRequestId=${encodeURIComponent(stkData.checkoutRequestId)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.payment && applyPaymentStatus(data.payment)) {
            clearInterval(timer);
            return;
          }
        }
        // After 15 seconds (~5 polls), trigger a live Safaricom STK Push Query fallback once every 15s
        if (attempts % 5 === 0) {
          const qRes = await fetch("/api/mpesa/query", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ checkoutRequestId: stkData.checkoutRequestId }),
          });
          if (qRes.ok) {
            const qData = await qRes.json();
            if (qData.payment) {
              const p = qData.payment;
              const done = applyPaymentStatus({
                status: p.status,
                receipt: p.mpesa_receipt_number,
                creditsAllocated: qData.processed?.creditsAllocated,
                membershipStatus: qData.processed?.membershipStatus,
                resultDesc: p.result_desc,
              });
              if (done) {
                clearInterval(timer);
                return;
              }
            }
          }
        }
      } catch {
        // retry on transient network error
      }

      if (attempts >= maxAttempts) {
        clearInterval(timer);
      }
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, step, stkData, applyPaymentStatus]);

  if (!open) return null;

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

  const handleManualVerify = async () => {
    if (!stkData) return;
    setChecking(true);
    setError("");
    try {
      const res = await fetch("/api/mpesa/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkoutRequestId: stkData.checkoutRequestId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not verify status yet.");
        return;
      }
      if (data.payment) {
        const finished = applyPaymentStatus({
          status: data.payment.status,
          receipt: data.payment.mpesa_receipt_number,
          creditsAllocated: data.processed?.creditsAllocated,
          membershipStatus: data.processed?.membershipStatus,
          resultDesc: data.payment.result_desc,
        });
        if (!finished) {
          setError(data.darajaMessage || "Still awaiting M-Pesa PIN confirmation on your phone.");
        }
      }
    } catch {
      setError("Network error while verifying with Safaricom.");
    } finally {
      setChecking(false);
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
              Safaricom M-Pesa STK Push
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
                Server-side verified via Safaricom Daraja callback. Unused monthly credits expire at cycle end.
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
              <div className="space-y-4 rounded-xl border border-[#4ade80]/25 bg-[#0b130e] p-4">
                <div className="flex items-center gap-3 text-sm text-[#d9f7e3]">
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#4ade80]" />
                  <div>
                    <div className="font-semibold text-white">
                      Check your phone and enter your M-Pesa PIN
                    </div>
                    <div className="text-xs text-[#9ebaa7]">
                      This window will confirm automatically as soon as Safaricom verifies payment.
                    </div>
                  </div>
                </div>

                {error && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  disabled={checking}
                  onClick={handleManualVerify}
                  className="btn-ghost flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs uppercase"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
                  {checking ? "Checking with Safaricom..." : "I've Entered My PIN — Verify Status"}
                </button>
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
                  {resultInfo.receipt || "Verified"}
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
