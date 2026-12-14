"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Loader2,
  Shield,
  Trophy,
  UserPlus,
  Settings,
  FileText,
  DollarSign,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";

interface AdminOverview {
  financials: {
    revDaily: number;
    revWeekly: number;
    revMonthly: number;
    subscriptionRevenue: number;
    walkInRevenue: number;
    merchRevenue: number;
    mpesaCollections: number;
    cashCollections: number;
    refundedTotal: number;
    loyaltyTotals: { issued: number; redeemed: number };
    totalGames: number;
    membershipCounts: { status: string; count: number }[];
  };
  tableUtilization: {
    id: string;
    table_number: number;
    name: string;
    status: string;
    games_played: number;
    credits_used: number;
    cash_generated: number;
  }[];
  staffActivity: {
    id: string;
    full_name: string;
    email: string;
    role: string;
    status: string;
    games_recorded: number;
    actions_logged: number;
  }[];
  members: {
    id: string;
    member_code: string;
    full_name: string;
    email: string;
    phone: string;
    status: string;
    membership: { package_name: string; credits_remaining: number; status: string };
    loyalty: { balance: number };
  }[];
  pendingMemberships: {
    id: string;
    full_name: string;
    member_code: string;
    package_name: string;
    price_ksh: number;
    created_at: string;
  }[];
  allMemberships: {
    id: string;
    full_name: string;
    member_code: string;
    package_name: string;
    status: string;
    credits_remaining: number;
    credits_allocated: number;
    expires_at: string;
  }[];
  recentPayments: {
    id: string;
    full_name: string | null;
    package_name: string | null;
    amount_ksh: number;
    mpesa_receipt_number: string | null;
    payment_method: string;
    payment_type: string;
    status: string;
    created_at: string;
  }[];
  merchOrders: {
    id: string;
    order_code: string;
    customer_name: string;
    customer_phone: string;
    size: string;
    custom_back_name: string | null;
    quantity: number;
    total_ksh: number;
    payment_method: string;
    payment_status: string;
    mpesa_receipt_number: string | null;
    fulfillment_status: string;
    created_at: string;
  }[];
  auditLogs: {
    id: string;
    actor_name: string | null;
    actor_role: string;
    action: string;
    entity_type: string;
    details_json: string;
    created_at: string;
  }[];
  branches: {
    id: string;
    name: string;
    address: string;
    phone: string;
    status: string;
  }[];
  settings: Record<string, string>;
}

export default function SuperAdminPortalPage() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<
    "financials" | "members" | "payments" | "merch" | "competitions" | "staff" | "settings" | "audit"
  >("financials");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Forms
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [staffForm, setStaffForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    role: "pool_attendant",
  });
  const [branchForm, setBranchForm] = useState({
    branchName: "",
    address: "",
    city: "Nairobi",
    branchPhone: "",
    branchEmail: "",
  });
  const [compForm, setCompForm] = useState({
    name: "",
    type: "tournament",
    format: "single_elimination",
    startDate: new Date().toISOString().slice(0, 10),
    maxPlayers: "16",
    prizeDescription: "KSh 15,000 + Framaks Trophy",
    description: "Free-entry club competition at Framaks Arena.",
  });

  const isAuthorized =
    user && ["super_admin", "accountant", "branch_manager"].includes(user.role);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as AdminOverview;
        setData(json);
        setSettingsForm(json.settings || {});
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthorized) load();
    else if (!authLoading) setLoading(false);
  }, [authLoading, isAuthorized, load]);

  const adminPost = async (payload: Record<string, unknown>, okText: string) => {
    setMsg(null);
    const res = await fetch("/api/admin/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ type: "err", text: json.error || "Action failed" });
    } else {
      setMsg({ type: "ok", text: okText });
      load();
    }
  };

  const createCompetition = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/competitions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        ...compForm,
        maxPlayers: Number(compForm.maxPlayers),
      }),
    });
    const json = await res.json();
    if (!res.ok) setMsg({ type: "err", text: json.error || "Could not create competition" });
    else {
      setMsg({ type: "ok", text: `Created free-entry competition "${compForm.name}"!` });
      setCompForm({ ...compForm, name: "" });
      load();
    }
  };

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#070709] text-sm text-[#9ca2b2]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#d4af37]" />
        Loading Super Admin Portal...
      </div>
    );
  }

  if (!isAuthorized || !data) {
    return (
      <div className="bg-[#070709] py-24 text-center">
        <div className="surface-card mx-auto max-w-md rounded-2xl p-8">
          <Shield className="mx-auto h-10 w-10 text-[#d4af37]" />
          <h1 className="font-display mt-3 text-3xl font-bold text-white uppercase">
            Super Admin Access Required
          </h1>
          <p className="mt-2 text-sm text-[#9fa5b5]">
            Sign in with a Super Admin account to manage club financials, M-Pesa payments,
            memberships, branches, and audit logs.
          </p>
          <Link href="/login" className="btn-gold mt-6 inline-block rounded-xl px-6 py-3 text-xs uppercase">
            Go to Admin Login
          </Link>
        </div>
      </div>
    );
  }

  const f = data.financials;

  return (
    <div className="bg-[#070709] pb-24">
      <section className="border-b border-white/[0.08] py-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <p className="text-xs font-bold tracking-[0.24em] text-[#d4af37] uppercase">
              Framaks Arena Administration Portal
            </p>
            <h1 className="font-display mt-1 text-4xl font-bold text-white uppercase">
              Super Admin Executive Console
            </h1>
            <p className="mt-1 text-xs text-[#9197a6]">
              Signed in as <strong className="text-white">{user.full_name}</strong> • Role:{" "}
              <span className="text-[#e7c866] uppercase">{user.role.replace("_", " ")}</span>
            </p>
          </div>
          <div className="flex gap-2.5">
            <Link href="/attendant" className="btn-ghost rounded-xl px-4 py-2.5 text-xs uppercase">
              Pool Attendant Desk
            </Link>
            <Link href="/tournaments" className="btn-gold rounded-xl px-4 py-2.5 text-xs uppercase">
              Manage Brackets
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {msg && (
          <div
            className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
              msg.type === "ok"
                ? "border-[#4ade80]/30 bg-[#14261a] text-[#dcfce7]"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-4">
          {[
            { id: "financials", label: "Financials & Tables" },
            { id: "members", label: `Members (${data.members.length})` },
            { id: "payments", label: `M-Pesa & Cash (${data.recentPayments.length})` },
            { id: "merch", label: `Jersey Orders (${(data.merchOrders || []).length})` },
            { id: "competitions", label: "Create Competition" },
            { id: "staff", label: `Staff & Roles (${data.staffActivity.length})` },
            { id: "settings", label: "Branches & Settings" },
            { id: "audit", label: `Audit Logs (${data.auditLogs.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold tracking-wider uppercase transition ${
                tab === t.id
                  ? "bg-[#d4af37] text-[#09090b]"
                  : "bg-white/[0.04] text-[#a6acb9] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* MERCH ORDERS FULFILLMENT */}
        {tab === "merch" && (
          <div className="surface-card mt-6 rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold text-white uppercase">
              Official Jersey Orders (KSh 2,500)
            </h2>
            <p className="mt-1 text-xs text-[#8f96a6]">
              Track M-Pesa jersey orders, custom back-name prints, and desk pickup fulfillment.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] tracking-wider text-[#8f96a6] uppercase">
                    <th className="pb-3 pr-4">Order</th>
                    <th className="pb-3 pr-4">Customer</th>
                    <th className="pb-3 pr-4">Size / Qty</th>
                    <th className="pb-3 pr-4">Back Name</th>
                    <th className="pb-3 pr-4">Total / Payment</th>
                    <th className="pb-3 text-right">Fulfillment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {(data.merchOrders || []).map((o) => (
                    <tr key={o.id}>
                      <td className="font-mono-code py-3 pr-4 font-bold text-[#e7c866]">
                        {o.order_code}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-white">{o.customer_name}</div>
                        <div className="text-[#888e9e]">{o.customer_phone}</div>
                      </td>
                      <td className="py-3 pr-4 text-white">
                        {o.size} × {o.quantity}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#e7c866]">
                        {o.custom_back_name || "No Print"}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-mono-code font-bold text-white">
                          KSh {o.total_ksh.toLocaleString()}
                        </div>
                        <div className="text-[10px] text-[#4ade80] uppercase">
                          {o.payment_status} {o.mpesa_receipt_number ? `• ${o.mpesa_receipt_number}` : ""}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <select
                          value={o.fulfillment_status}
                          onChange={async (e) => {
                            await fetch("/api/merch", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                orderId: o.id,
                                fulfillmentStatus: e.target.value,
                              }),
                            });
                            setMsg({ type: "ok", text: `Updated ${o.order_code} fulfillment status.` });
                            load();
                          }}
                          className="input-dark rounded-lg px-2.5 py-1.5 text-[11px] font-bold uppercase"
                        >
                          <option value="pending">Pending</option>
                          <option value="printing">Printing</option>
                          <option value="ready_for_pickup">Ready for Pickup</option>
                          <option value="delivered">Delivered</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FINANCIALS & TABLE UTILIZATION */}
        {tab === "financials" && (
          <div className="mt-6 space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="surface-card rounded-xl p-5">
                <div className="flex items-center justify-between text-xs text-[#8f96a6] uppercase">
                  <span>Daily / Weekly Rev</span>
                  <DollarSign className="h-4 w-4 text-[#d4af37]" />
                </div>
                <div className="font-display mt-1 text-3xl font-bold text-white">
                  KSh {f.revDaily.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-[#9ca2b2]">
                  7-Day Total: <strong className="text-[#e7c866]">KSh {f.revWeekly.toLocaleString()}</strong>
                </div>
              </div>

              <div className="surface-card rounded-xl p-5">
                <div className="text-xs text-[#8f96a6] uppercase">Monthly Revenue (30d)</div>
                <div className="font-display mt-1 text-3xl font-bold text-[#e7c866]">
                  KSh {f.revMonthly.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-[#9ca2b2]">
                  Refunds: KSh {f.refundedTotal.toLocaleString()}
                </div>
              </div>

              <div className="surface-card rounded-xl p-5">
                <div className="text-xs text-[#8f96a6] uppercase">Subs / Walk-in / Merch</div>
                <div className="font-display mt-1 text-2xl font-bold text-white">
                  Subs: KSh {f.subscriptionRevenue.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-[#4ade80]">
                  Walk-in: KSh {f.walkInRevenue.toLocaleString()} • Merch: KSh {(f.merchRevenue || 0).toLocaleString()}
                </div>
              </div>

              <div className="surface-card rounded-xl p-5">
                <div className="text-xs text-[#8f96a6] uppercase">All-Time M-Pesa vs Cash</div>
                <div className="font-display mt-1 text-2xl font-bold text-[#4ade80]">
                  M-Pesa: KSh {f.mpesaCollections.toLocaleString()}
                </div>
                <div className="mt-1 text-xs text-[#d2d6e0]">
                  Cash Desk: KSh {f.cashCollections.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Loyalty & Table Utilization */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="surface-card rounded-2xl p-6 lg:col-span-7">
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  Pool Table Utilization (3 Tables)
                </h2>
                <div className="mt-4 space-y-3">
                  {data.tableUtilization.map((t) => (
                    <div
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0b0c10] p-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">{t.name}</div>
                        <div className="text-[#888e9e]">Status: {t.status.toUpperCase()}</div>
                      </div>
                      <div className="flex gap-5 text-right">
                        <div>
                          <div className="text-[10px] text-[#8f96a6] uppercase">Games</div>
                          <div className="font-mono-code font-bold text-white">{t.games_played}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#8f96a6] uppercase">Credits</div>
                          <div className="font-mono-code font-bold text-[#e7c866]">{t.credits_used}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-[#8f96a6] uppercase">Cash</div>
                          <div className="font-mono-code font-bold text-[#4ade80]">
                            KSh {t.cash_generated}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="surface-card rounded-2xl p-6 lg:col-span-5">
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  Loyalty &amp; Membership Health
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#0b0c10] p-4">
                    <div className="text-[10px] text-[#8f96a6] uppercase">Points Issued</div>
                    <div className="font-display mt-1 text-3xl font-bold text-[#e7c866]">
                      {f.loyaltyTotals.issued}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0b0c10] p-4">
                    <div className="text-[10px] text-[#8f96a6] uppercase">Points Redeemed</div>
                    <div className="font-display mt-1 text-3xl font-bold text-[#4ade80]">
                      {f.loyaltyTotals.redeemed}
                    </div>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  {f.membershipCounts.map((mc) => (
                    <div
                      key={mc.status}
                      className="flex justify-between rounded-lg bg-[#0b0c10] px-3.5 py-2.5 text-xs"
                    >
                      <span className="text-[#a4aab8] uppercase">{mc.status.replace("_", " ")}</span>
                      <span className="font-mono-code font-bold text-white">{mc.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MEMBERS & APPROVALS */}
        {tab === "members" && (
          <div className="mt-6 space-y-6">
            {data.pendingMemberships.length > 0 && (
              <div className="surface-card rounded-2xl border-[#d4af37]/50 p-6">
                <h2 className="font-display text-2xl font-bold text-[#e7c866] uppercase">
                  Pending Membership Approvals ({data.pendingMemberships.length})
                </h2>
                <div className="mt-4 space-y-2.5">
                  {data.pendingMemberships.map((pm) => (
                    <div
                      key={pm.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#0b0c10] p-4 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-white">
                          {pm.full_name} ({pm.member_code}) — {pm.package_name}
                        </div>
                        <div className="text-[#8f96a6]">
                          Paid KSh {pm.price_ksh.toLocaleString()} • Pending Approval
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() =>
                            adminPost(
                              { action: "membership_status", membershipId: pm.id, status: "active" },
                              `Approved ${pm.full_name}'s ${pm.package_name} membership!`
                            )
                          }
                          className="btn-gold rounded-lg px-3.5 py-1.5 text-[11px] uppercase"
                        >
                          Approve &amp; Allocate Credits
                        </button>
                        <button
                          onClick={() =>
                            adminPost(
                              { action: "membership_status", membershipId: pm.id, status: "rejected" },
                              "Membership rejected."
                            )
                          }
                          className="rounded-lg border border-red-500/30 px-3 py-1.5 text-[11px] font-bold text-red-300 uppercase"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="surface-card rounded-2xl p-6">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Registered Members Directory
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[10px] tracking-wider text-[#8f96a6] uppercase">
                      <th className="pb-3 pr-4">Member</th>
                      <th className="pb-3 pr-4">Code</th>
                      <th className="pb-3 pr-4">Tier</th>
                      <th className="pb-3 pr-4">Credits</th>
                      <th className="pb-3 pr-4">Loyalty Pts</th>
                      <th className="pb-3 pr-4">Status</th>
                      <th className="pb-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {data.members.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-white">{m.full_name}</div>
                          <div className="text-[#888e9e]">{m.email}</div>
                        </td>
                        <td className="font-mono-code py-3 pr-4 text-[#e7c866]">{m.member_code}</td>
                        <td className="py-3 pr-4 font-semibold text-white">
                          {m.membership.package_name}
                        </td>
                        <td className="font-mono-code py-3 pr-4 text-[#d2d6e0]">
                          {m.membership.credits_remaining}
                        </td>
                        <td className="font-mono-code py-3 pr-4 text-[#4ade80]">
                          {m.loyalty.balance}
                        </td>
                        <td className="py-3 pr-4 uppercase">{m.status}</td>
                        <td className="py-3 text-right">
                          <button
                            onClick={() =>
                              adminPost(
                                {
                                  action: "user_status",
                                  userId: m.id,
                                  status: m.status === "active" ? "suspended" : "active",
                                },
                                `Updated ${m.full_name}'s account status.`
                              )
                            }
                            className="rounded border border-white/15 px-2.5 py-1 text-[10px] font-bold uppercase hover:border-[#d4af37]"
                          >
                            {m.status === "active" ? "Suspend" : "Reactivate"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* M-PESA & CASH PAYMENTS */}
        {tab === "payments" && (
          <div className="surface-card mt-6 rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold text-white uppercase">
              All M-Pesa &amp; Cash Transactions
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] tracking-wider text-[#8f96a6] uppercase">
                    <th className="pb-3 pr-4">Date</th>
                    <th className="pb-3 pr-4">Customer</th>
                    <th className="pb-3 pr-4">Category</th>
                    <th className="pb-3 pr-4">Receipt</th>
                    <th className="pb-3 pr-4">Method</th>
                    <th className="pb-3 pr-4">Amount</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {data.recentPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 text-[#9fa5b5]">
                        {new Date(p.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 pr-4 font-semibold text-white">
                        {p.full_name || "Walk-in Guest"}
                      </td>
                      <td className="py-3 pr-4 text-[#d2d6e0]">
                        {p.package_name || p.payment_type.replace("_", " ")}
                      </td>
                      <td className="font-mono-code py-3 pr-4 text-[#e7c866]">
                        {p.mpesa_receipt_number || "—"}
                      </td>
                      <td className="py-3 pr-4 uppercase">{p.payment_method}</td>
                      <td className="font-mono-code py-3 pr-4 font-bold text-white">
                        KSh {p.amount_ksh.toLocaleString()}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            p.status === "completed"
                              ? "bg-[#1a2e1f] text-[#4ade80]"
                              : p.status === "refunded"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {p.status === "completed" && (
                          <button
                            onClick={() =>
                              adminPost(
                                { action: "refund_payment", paymentId: p.id },
                                "Payment marked refunded & recorded in audit log."
                              )
                            }
                            className="rounded border border-red-500/30 px-2.5 py-1 text-[10px] font-bold text-red-300 uppercase"
                          >
                            Refund
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CREATE COMPETITION */}
        {tab === "competitions" && (
          <form onSubmit={createCompetition} className="surface-card mt-6 max-w-2xl rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[#d4af37]" />
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Launch Free-Entry Tournament or League
              </h2>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                  Competition Name *
                </label>
                <input
                  required
                  value={compForm.name}
                  onChange={(e) => setCompForm({ ...compForm, name: e.target.value })}
                  placeholder="e.g. January Championship Cup"
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-3 text-sm"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Type</label>
                  <select
                    value={compForm.type}
                    onChange={(e) => setCompForm({ ...compForm, type: e.target.value })}
                    className="input-dark mt-1.5 w-full rounded-xl px-3 py-3 text-xs"
                  >
                    <option value="tournament">Tournament</option>
                    <option value="league">Club League</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Format</label>
                  <select
                    value={compForm.format}
                    onChange={(e) => setCompForm({ ...compForm, format: e.target.value })}
                    className="input-dark mt-1.5 w-full rounded-xl px-3 py-3 text-xs"
                  >
                    <option value="single_elimination">Single Elimination</option>
                    <option value="double_elimination">Double Elimination</option>
                    <option value="round_robin">Round Robin</option>
                    <option value="weekly_tournament">Weekly Tournament</option>
                    <option value="monthly_championship">Monthly Championship</option>
                    <option value="pool_league">Pool League</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Start Date</label>
                  <input
                    type="date"
                    required
                    value={compForm.startDate}
                    onChange={(e) => setCompForm({ ...compForm, startDate: e.target.value })}
                    className="input-dark mt-1.5 w-full rounded-xl px-3 py-2.5 text-xs"
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Max Players</label>
                  <input
                    type="number"
                    min={4}
                    max={64}
                    value={compForm.maxPlayers}
                    onChange={(e) => setCompForm({ ...compForm, maxPlayers: e.target.value })}
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Prize Purse</label>
                  <input
                    value={compForm.prizeDescription}
                    onChange={(e) => setCompForm({ ...compForm, prizeDescription: e.target.value })}
                    className="input-dark mt-1.5 w-full rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Description</label>
                <textarea
                  rows={3}
                  value={compForm.description}
                  onChange={(e) => setCompForm({ ...compForm, description: e.target.value })}
                  className="input-dark mt-1.5 w-full rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
              <button type="submit" className="btn-gold rounded-xl px-6 py-3 text-xs uppercase">
                Create Free-Entry Competition
              </button>
            </div>
          </form>
        )}

        {/* STAFF & FUTURE ROLES */}
        {tab === "staff" && (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="surface-card rounded-2xl p-6 lg:col-span-7">
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Staff Accounts &amp; Operational Activity
              </h2>
              <div className="mt-4 space-y-2.5">
                {data.staffActivity.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0b0c10] p-4 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{s.full_name}</div>
                      <div className="text-[#8f96a6]">
                        {s.email} •{" "}
                        <span className="font-bold text-[#e7c866] uppercase">
                          {s.role.replace("_", " ")}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-[#a4aab8]">
                        Games: <strong className="text-white">{s.games_recorded}</strong> • Audit:{" "}
                        <strong className="text-white">{s.actions_logged}</strong>
                      </span>
                      {s.id !== user.id && (
                        <button
                          onClick={() =>
                            adminPost(
                              {
                                action: "user_status",
                                userId: s.id,
                                status: s.status === "active" ? "suspended" : "active",
                              },
                              `Updated staff status for ${s.full_name}.`
                            )
                          }
                          className="rounded border border-white/15 px-2.5 py-1 text-[10px] font-bold uppercase"
                        >
                          {s.status === "active" ? "Suspend" : "Activate"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                adminPost({ action: "create_staff", ...staffForm }, "Staff account created!");
                setStaffForm({ fullName: "", email: "", phone: "", password: "", role: "pool_attendant" });
              }}
              className="surface-card rounded-2xl p-6 lg:col-span-5"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#d4af37]" />
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  Create Staff Account
                </h2>
              </div>
              <div className="mt-4 space-y-3">
                <input
                  required
                  placeholder="Full Name"
                  value={staffForm.fullName}
                  onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })}
                  className="input-dark w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  required
                  type="email"
                  placeholder="Staff Email"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  className="input-dark w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  required
                  placeholder="Phone Number"
                  value={staffForm.phone}
                  onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                  className="input-dark w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  required
                  type="password"
                  placeholder="Initial Password"
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  className="input-dark w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <select
                  value={staffForm.role}
                  onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                  className="input-dark w-full rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="pool_attendant">Pool Attendant</option>
                  <option value="tournament_manager">Tournament Manager</option>
                  <option value="accountant">Accountant</option>
                  <option value="branch_manager">Branch Manager</option>
                  <option value="super_admin">Super Admin</option>
                </select>
                <button type="submit" className="btn-gold w-full rounded-xl py-3 text-xs uppercase">
                  Create Staff Login
                </button>
              </div>
            </form>
          </div>
        )}

        {/* SYSTEM SETTINGS & MULTI-BRANCH */}
        {tab === "settings" && (
          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            <div className="surface-card rounded-2xl p-6 lg:col-span-7">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-[#d4af37]" />
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  Arena Rules &amp; Daraja Policy Settings
                </h2>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Membership Activation Policy
                  </label>
                  <select
                    value={settingsForm.require_membership_approval || "0"}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        require_membership_approval: e.target.value,
                      })
                    }
                    className="input-dark mt-1.5 w-full rounded-xl px-3 py-2.5 text-xs"
                  >
                    <option value="0">Auto-Activate on Verified M-Pesa Callback</option>
                    <option value="1">Require Super Admin Manual Approval</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    M-Pesa Environment Mode
                  </label>
                  <select
                    value={settingsForm.mpesa_mode || "sandbox"}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, mpesa_mode: e.target.value })
                    }
                    className="input-dark mt-1.5 w-full rounded-xl px-3 py-2.5 text-xs"
                  >
                    <option value="sandbox">Interactive Built-in Simulator</option>
                    <option value="daraja_sandbox">Safaricom Daraja Sandbox API</option>
                    <option value="production">Safaricom Daraja Production Live</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Opening Time
                  </label>
                  <input
                    value={settingsForm.opening_time || "10:00"}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, opening_time: e.target.value })
                    }
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Closing Time
                  </label>
                  <input
                    value={settingsForm.closing_time || "23:00"}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, closing_time: e.target.value })
                    }
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Walk-in Game Price (KSh)
                  </label>
                  <input
                    value={settingsForm.walk_in_game_price || "30"}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, walk_in_game_price: e.target.value })
                    }
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Paybill / Till Shortcode
                  </label>
                  <input
                    value={settingsForm.mpesa_shortcode || "174379"}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, mpesa_shortcode: e.target.value })
                    }
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={() =>
                    adminPost(
                      { action: "update_settings", settings: settingsForm },
                      "System settings saved & logged in audit trail."
                    )
                  }
                  className="btn-gold rounded-xl px-6 py-3 text-xs uppercase"
                >
                  Save System Configuration
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setMsg(null);
                    const res = await fetch("/api/mpesa/config-check", { method: "POST" });
                    const json = await res.json();
                    if (res.ok && json.ok) {
                      setMsg({
                        type: "ok",
                        text: `${json.message} (Paybill/Shortcode: ${json.shortcode}, ${json.latencyMs}ms)`,
                      });
                    } else {
                      setMsg({
                        type: "err",
                        text: json.error || "Daraja OAuth check failed. Verify .env credentials.",
                      });
                    }
                  }}
                  className="btn-ghost rounded-xl px-5 py-3 text-xs uppercase"
                >
                  Test Daraja OAuth Connection
                </button>
              </div>
              <p className="mt-3 text-[11px] text-[#888e9e]">
                Note: Server <code className="text-[#e7c866]">.env</code> values (
                <code className="text-white">MPESA_MODE</code>,{" "}
                <code className="text-white">MPESA_SHORTCODE</code>, Consumer Key/Secret &amp; Passkey)
                automatically take priority in production and are never exposed to browsers.
              </p>
            </div>

            <div className="surface-card rounded-2xl p-6 lg:col-span-5">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#d4af37]" />
                <h2 className="font-display text-2xl font-bold text-white uppercase">
                  Multi-Branch Management
                </h2>
              </div>
              <div className="mt-4 space-y-2.5">
                {data.branches.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{b.name}</span>
                      <span className="text-[10px] font-bold text-[#e7c866] uppercase">
                        {b.status.replace("_", " ")}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[#888e9e]">{b.address}</div>
                  </div>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  adminPost({ action: "create_branch", ...branchForm }, "New branch added!");
                  setBranchForm({
                    branchName: "",
                    address: "",
                    city: "Nairobi",
                    branchPhone: "",
                    branchEmail: "",
                  });
                }}
                className="mt-5 space-y-2.5 border-t border-white/[0.08] pt-4"
              >
                <div className="text-xs font-bold text-[#d4af37] uppercase">Add Future Branch</div>
                <input
                  required
                  placeholder="Branch Name (e.g. Mombasa Road Arena)"
                  value={branchForm.branchName}
                  onChange={(e) => setBranchForm({ ...branchForm, branchName: e.target.value })}
                  className="input-dark w-full rounded-lg px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Address"
                  value={branchForm.address}
                  onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
                  className="input-dark w-full rounded-lg px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    required
                    placeholder="Phone"
                    value={branchForm.branchPhone}
                    onChange={(e) => setBranchForm({ ...branchForm, branchPhone: e.target.value })}
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Email"
                    value={branchForm.branchEmail}
                    onChange={(e) => setBranchForm({ ...branchForm, branchEmail: e.target.value })}
                    className="input-dark rounded-lg px-3 py-2 text-xs"
                  />
                </div>
                <button type="submit" className="btn-ghost w-full rounded-lg py-2.5 text-xs uppercase">
                  Add Branch Location
                </button>
              </form>
            </div>
          </div>
        )}

        {/* AUDIT LOGS */}
        {tab === "audit" && (
          <div className="surface-card mt-6 rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#d4af37]" />
              <h2 className="font-display text-2xl font-bold text-white uppercase">
                Immutable Security Audit Logs
              </h2>
            </div>
            <div className="mt-4 space-y-2">
              {data.auditLogs.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0b0c10] px-4 py-3 text-xs"
                >
                  <div>
                    <span className="font-mono-code font-bold text-[#e7c866]">{a.action}</span>
                    <span className="mx-2 text-[#6c7280]">•</span>
                    <span className="text-white">{a.actor_name || "System"}</span>
                    <span className="ml-1.5 text-[10px] text-[#8f96a6] uppercase">
                      ({a.actor_role})
                    </span>
                    <div className="font-mono-code mt-1 text-[10px] text-[#7c8291]">
                      {a.details_json}
                    </div>
                  </div>
                  <div className="text-[11px] text-[#7c8291]">
                    {new Date(a.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
