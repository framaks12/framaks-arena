"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Crown,
  Edit3,
  Globe,
  LayoutGrid,
  Loader2,
  Plus,
  Shield,
  Trophy,
  UserCheck,
  UserPlus,
  Settings,
  FileText,
  DollarSign,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { useSiteConfig } from "@/components/SiteConfigContext";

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
  poolTables: {
    id: string;
    table_number: number;
    name: string;
    table_type: string;
    status: string;
  }[];
  packages: {
    id: string;
    name: string;
    price_ksh: number;
    monthly_credits: number;
    booking_priority: number;
    tournament_priority: string;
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
    city: string;
    phone: string;
    email: string;
    opening_time: string;
    closing_time: string;
    status: string;
  }[];
  settings: Record<string, string>;
}

export default function SuperAdminPortalPage() {
  const { user, loading: authLoading, refresh: refreshAuth } = useAuth();
  const { config, refreshConfig } = useSiteConfig();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<
    "financials" | "members" | "payments" | "merch" | "competitions" | "staff" | "settings" | "audit"
  >("financials");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Forms
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});
  const [pkgEdits, setPkgEdits] = useState<
    Record<string, { name: string; price: string; credits: string; priority: string }>
  >({});
  const [tableEdits, setTableEdits] = useState<
    Record<string, { name: string; type: string; status: string }>
  >({});
  const [newTableForm, setNewTableForm] = useState({
    tableName: "",
    tableType: "Tournament Blue-Felt Slate",
  });
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [editBranchForm, setEditBranchForm] = useState({
    branchName: "",
    address: "",
    city: "Nairobi",
    branchPhone: "",
    branchEmail: "",
    openingTime: "10:00",
    closingTime: "23:00",
    branchStatus: "active",
  });
  const [profileForm, setProfileForm] = useState({
    fullName: "",
    nickname: "",
    phone: "",
    newPassword: "",
  });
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
        const pMap: Record<string, { name: string; price: string; credits: string; priority: string }> = {};
        for (const p of json.packages || []) {
          pMap[p.id] = {
            name: p.name,
            price: String(p.price_ksh),
            credits: String(p.monthly_credits),
            priority: p.tournament_priority,
          };
        }
        setPkgEdits(pMap);

        const tMap: Record<string, { name: string; type: string; status: string }> = {};
        for (const t of json.poolTables || []) {
          tMap[t.id] = { name: t.name, type: t.table_type, status: t.status };
        }
        setTableEdits(tMap);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthorized) load();
    else if (!authLoading) setLoading(false);
  }, [authLoading, isAuthorized, load]);

  useEffect(() => {
    if (user) {
      setProfileForm((prev) => ({
        ...prev,
        fullName: prev.fullName || user.full_name,
        nickname: prev.nickname || user.nickname || "",
        phone: prev.phone || user.phone || "",
      }));
    }
  }, [user]);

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
      await Promise.all([load(), refreshConfig(), refreshAuth()]);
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
            { id: "settings", label: "Club Info & Settings" },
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
              Official Jersey Orders (KSh {config.jerseyPriceKsh.toLocaleString()})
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

        {/* CLUB INFO, PRICING, PACKAGES, TABLES, BRANCHES & ADMIN PROFILE */}
        {tab === "settings" && (
          <div className="mt-6 space-y-6">
            {/* 1. CLUB IDENTITY, ADDRESS, CONTACTS, SOCIALS & MERCH */}
            <div className="surface-card rounded-2xl p-6">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2">
                  <Globe className="h-5 w-5 text-[#d4af37]" />
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white uppercase">
                      Club Contact, Address, Socials &amp; Merch Pricing
                    </h2>
                    <p className="text-xs text-[#8f96a6]">
                      Changes here update the Footer, Contact page, Homepage, About page, and Jersey Shop immediately — no rebuild needed.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Club Name</label>
                  <input
                    value={settingsForm.club_name || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, club_name: e.target.value })}
                    placeholder="FRAMAKS ARENA"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Club Tagline</label>
                  <input
                    value={settingsForm.club_tagline || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, club_tagline: e.target.value })}
                    placeholder="Born to Break. Built to Win."
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Flagship Branch Name
                  </label>
                  <input
                    value={settingsForm.flagship_name || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, flagship_name: e.target.value })}
                    placeholder="Framaks Arena — Nairobi Flagship"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-[#e7c866] uppercase">
                    Physical Address (Shown on Contact &amp; Footer)
                  </label>
                  <input
                    value={settingsForm.club_address || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, club_address: e.target.value })}
                    placeholder="e.g. Ground Floor, Arcade Plaza, Ngong Road, Nairobi"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">City / Town</label>
                  <input
                    value={settingsForm.club_city || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, club_city: e.target.value })}
                    placeholder="Nairobi"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#e7c866] uppercase">
                    Phone Number (Calls &amp; Desk)
                  </label>
                  <input
                    value={settingsForm.club_phone || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, club_phone: e.target.value })}
                    placeholder="+254 7XX XXX XXX"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#e7c866] uppercase">
                    WhatsApp Number
                  </label>
                  <input
                    value={settingsForm.club_whatsapp || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, club_whatsapp: e.target.value })}
                    placeholder="+254 7XX XXX XXX"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#e7c866] uppercase">
                    Official Club Email
                  </label>
                  <input
                    type="email"
                    value={settingsForm.club_email || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, club_email: e.target.value })}
                    placeholder="arena@framaks.online"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Instagram Handle</label>
                  <input
                    value={settingsForm.instagram_handle || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, instagram_handle: e.target.value })}
                    placeholder="@framaksarena"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">X / Twitter Handle</label>
                  <input
                    value={settingsForm.twitter_handle || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, twitter_handle: e.target.value })}
                    placeholder="@FramaksArenaKE"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">TikTok Handle</label>
                  <input
                    value={settingsForm.tiktok_handle || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, tiktok_handle: e.target.value })}
                    placeholder="@framaksarena"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">YouTube Channel</label>
                  <input
                    value={settingsForm.youtube_handle || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, youtube_handle: e.target.value })}
                    placeholder="Framaks Arena Pool TV"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Official Jersey Price (KSh)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={settingsForm.jersey_price_ksh || "2500"}
                    onChange={(e) => setSettingsForm({ ...settingsForm, jersey_price_ksh: e.target.value })}
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Jersey Pickup Note
                  </label>
                  <input
                    value={settingsForm.jersey_pickup_note || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, jersey_pickup_note: e.target.value })}
                    placeholder="Collect at the Framaks Arena front desk"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                    Homepage Announcement Banner (Optional — leave blank to hide)
                  </label>
                  <input
                    value={settingsForm.home_announcement || ""}
                    onChange={(e) => setSettingsForm({ ...settingsForm, home_announcement: e.target.value })}
                    placeholder="e.g. Friday Night 8-Ball Open kicks off at 7:00 PM — Free Entry!"
                    className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  onClick={() =>
                    adminPost(
                      { action: "update_settings", settings: settingsForm },
                      "Club details, address, phone, socials & merch pricing updated live!"
                    )
                  }
                  className="btn-gold rounded-xl px-6 py-3 text-xs uppercase"
                >
                  Save Club Details &amp; Public Info
                </button>
              </div>
            </div>

            {/* 2. ARENA OPERATIONS, LOYALTY & DARAJA + 3. SUPER ADMIN PROFILE */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="surface-card rounded-2xl p-6 lg:col-span-7">
                <div className="flex items-center gap-2">
                  <Settings className="h-5 w-5 text-[#d4af37]" />
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Arena Rules, Loyalty &amp; Daraja Settings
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
                      Opening Time (24h, e.g. 10:00)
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
                      Closing Time (24h, e.g. 23:00)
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
                      type="number"
                      min="0"
                      value={settingsForm.walk_in_game_price || "30"}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, walk_in_game_price: e.target.value })
                      }
                      className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                      Free Cancel Window (Hours)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={settingsForm.cancellation_window_hours || "2"}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          cancellation_window_hours: e.target.value,
                        })
                      }
                      className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                      Points Earned per Game
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={settingsForm.points_per_game || "1"}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, points_per_game: e.target.value })
                      }
                      className="input-dark mt-1.5 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                      Points for 1 Free Game
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={settingsForm.points_for_free_game || "30"}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, points_for_free_game: e.target.value })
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
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                      M-Pesa Account Reference Prefix
                    </label>
                    <input
                      value={settingsForm.mpesa_account_ref || "FRAMAKS"}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, mpesa_account_ref: e.target.value })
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
                        "Arena rules & Daraja settings saved & logged in audit trail."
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

              {/* SUPER ADMIN PROFILE */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  adminPost(
                    { action: "update_admin_profile", ...profileForm },
                    "Super Admin profile updated!"
                  );
                  setProfileForm((prev) => ({ ...prev, newPassword: "" }));
                }}
                className="surface-card rounded-2xl p-6 lg:col-span-5"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-[#d4af37]" />
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    My Admin Profile
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#8f96a6]">
                  Update your display name, nickname, phone number, or change your Super Admin password.
                </p>
                <div className="mt-5 space-y-3.5">
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Full Name</label>
                    <input
                      required
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                      placeholder="Franklin Makamba"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Nickname / Title</label>
                    <input
                      value={profileForm.nickname}
                      onChange={(e) => setProfileForm({ ...profileForm, nickname: e.target.value })}
                      placeholder="Founder"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">Admin Phone</label>
                    <input
                      value={profileForm.phone}
                      onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                      placeholder="0700..."
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#9fa5b5] uppercase">
                      New Password (Leave blank to keep current)
                    </label>
                    <input
                      type="password"
                      minLength={6}
                      value={profileForm.newPassword}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, newPassword: e.target.value })
                      }
                      placeholder="Min 6 characters"
                      className="input-dark mt-1 w-full rounded-xl px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <button type="submit" className="btn-gold w-full rounded-xl py-3 text-xs uppercase">
                    Update My Admin Profile
                  </button>
                </div>
              </form>
            </div>

            {/* 4. MEMBERSHIP PACKAGES PRICING & CREDITS */}
            <div className="surface-card rounded-2xl p-6">
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-[#d4af37]" />
                <div>
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Membership Packages &amp; Monthly Pricing
                  </h2>
                  <p className="text-xs text-[#8f96a6]">
                    Edit tier names, monthly M-Pesa subscription prices, and included game credits live.
                  </p>
                </div>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {(data.packages || []).map((pkg) => {
                  const edit = pkgEdits[pkg.id] || {
                    name: pkg.name,
                    price: String(pkg.price_ksh),
                    credits: String(pkg.monthly_credits),
                    priority: pkg.tournament_priority,
                  };
                  return (
                    <div
                      key={pkg.id}
                      className="rounded-xl border border-white/[0.08] bg-[#0b0c10] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-lg font-bold text-[#e7c866] uppercase">
                          {pkg.id}
                        </span>
                        <span className="text-[10px] font-semibold text-[#888e9e] uppercase">
                          Priority #{pkg.booking_priority}
                        </span>
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-[#9fa5b5] uppercase">
                          Tier Name
                        </label>
                        <input
                          value={edit.name}
                          onChange={(e) =>
                            setPkgEdits({
                              ...pkgEdits,
                              [pkg.id]: { ...edit, name: e.target.value },
                            })
                          }
                          className="input-dark mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-semibold text-[#9fa5b5] uppercase">
                            Price (KSh)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={edit.price}
                            onChange={(e) =>
                              setPkgEdits({
                                ...pkgEdits,
                                [pkg.id]: { ...edit, price: e.target.value },
                              })
                            }
                            className="input-dark mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-[#9fa5b5] uppercase">
                            Games/Mo
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={edit.credits}
                            onChange={(e) =>
                              setPkgEdits({
                                ...pkgEdits,
                                [pkg.id]: { ...edit, credits: e.target.value },
                              })
                            }
                            className="input-dark mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] font-semibold text-[#9fa5b5] uppercase">
                          Tournament Priority
                        </label>
                        <input
                          value={edit.priority}
                          onChange={(e) =>
                            setPkgEdits({
                              ...pkgEdits,
                              [pkg.id]: { ...edit, priority: e.target.value },
                            })
                          }
                          className="input-dark mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          adminPost(
                            {
                              action: "update_package",
                              packageId: pkg.id,
                              packageName: edit.name,
                              priceKsh: Number(edit.price),
                              monthlyCredits: Number(edit.credits),
                              tournamentPriority: edit.priority,
                            },
                            `Updated ${edit.name} package (KSh ${Number(edit.price).toLocaleString()} / ${edit.credits} games)!`
                          )
                        }
                        className="btn-ghost w-full rounded-lg py-2 text-[11px] uppercase"
                      >
                        Save {pkg.id} Tier
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 5. POOL TABLES MANAGER + 6. MULTI-BRANCH MANAGEMENT */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="surface-card rounded-2xl p-6 lg:col-span-6">
                <div className="flex items-center gap-2">
                  <LayoutGrid className="h-5 w-5 text-[#d4af37]" />
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Pool Tables Manager ({(data.poolTables || []).length})
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#8f96a6]">
                  Rename tables, switch maintenance status, or add new tables as the arena expands.
                </p>
                <div className="mt-4 space-y-3">
                  {(data.poolTables || []).map((t) => {
                    const edit = tableEdits[t.id] || {
                      name: t.name,
                      type: t.table_type,
                      status: t.status,
                    };
                    return (
                      <div
                        key={t.id}
                        className="rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono-code font-bold text-[#e7c866]">
                            Table #{t.table_number}
                          </span>
                          <select
                            value={edit.status}
                            onChange={(e) =>
                              setTableEdits({
                                ...tableEdits,
                                [t.id]: { ...edit, status: e.target.value },
                              })
                            }
                            className="input-dark rounded-lg px-2.5 py-1 text-[11px]"
                          >
                            <option value="available">Available</option>
                            <option value="occupied">Occupied</option>
                            <option value="reserved">Reserved</option>
                            <option value="maintenance">Maintenance</option>
                          </select>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            value={edit.name}
                            onChange={(e) =>
                              setTableEdits({
                                ...tableEdits,
                                [t.id]: { ...edit, name: e.target.value },
                              })
                            }
                            placeholder="Table Display Name"
                            className="input-dark rounded-lg px-2.5 py-1.5 text-xs"
                          />
                          <input
                            value={edit.type}
                            onChange={(e) =>
                              setTableEdits({
                                ...tableEdits,
                                [t.id]: { ...edit, type: e.target.value },
                              })
                            }
                            placeholder="Table Surface / Type"
                            className="input-dark rounded-lg px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            adminPost(
                              {
                                action: "update_table",
                                tableId: t.id,
                                tableName: edit.name,
                                tableType: edit.type,
                                tableStatus: edit.status,
                              },
                              `Saved Table #${t.table_number} settings!`
                            )
                          }
                          className="btn-ghost rounded-lg px-3 py-1.5 text-[11px] uppercase"
                        >
                          Save Table #{t.table_number}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    adminPost(
                      { action: "create_table", ...newTableForm },
                      `Added new pool table "${newTableForm.tableName}"!`
                    );
                    setNewTableForm({
                      tableName: "",
                      tableType: "Tournament Blue-Felt Slate",
                    });
                  }}
                  className="mt-5 space-y-2.5 border-t border-white/[0.08] pt-4"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#d4af37] uppercase">
                    <Plus className="h-3.5 w-3.5" /> Add New Pool Table
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      required
                      placeholder="e.g. Table 4 — VIP Championship"
                      value={newTableForm.tableName}
                      onChange={(e) =>
                        setNewTableForm({ ...newTableForm, tableName: e.target.value })
                      }
                      className="input-dark rounded-lg px-3 py-2 text-xs"
                    />
                    <input
                      required
                      placeholder="Surface / Spec"
                      value={newTableForm.tableType}
                      onChange={(e) =>
                        setNewTableForm({ ...newTableForm, tableType: e.target.value })
                      }
                      className="input-dark rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <button type="submit" className="btn-ghost w-full rounded-lg py-2.5 text-xs uppercase">
                    Add Pool Table
                  </button>
                </form>
              </div>

              {/* MULTI-BRANCH MANAGEMENT */}
              <div className="surface-card rounded-2xl p-6 lg:col-span-6">
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-[#d4af37]" />
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    Multi-Branch Management
                  </h2>
                </div>
                <p className="mt-1 text-xs text-[#8f96a6]">
                  Edit your flagship location or add new Framaks Arena branches.
                </p>
                <div className="mt-4 space-y-2.5">
                  {data.branches.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-white/[0.06] bg-[#0b0c10] p-3.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{b.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#e7c866] uppercase">
                            {b.status.replace("_", " ")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingBranchId === b.id) {
                                setEditingBranchId(null);
                              } else {
                                setEditingBranchId(b.id);
                                setEditBranchForm({
                                  branchName: b.name,
                                  address: b.address,
                                  city: b.city || "Nairobi",
                                  branchPhone: b.phone,
                                  branchEmail: b.email,
                                  openingTime: b.opening_time || "10:00",
                                  closingTime: b.closing_time || "23:00",
                                  branchStatus: b.status || "active",
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#d4af37] hover:text-[#09090b]"
                          >
                            <Edit3 className="h-3 w-3" />
                            {editingBranchId === b.id ? "Close" : "Edit"}
                          </button>
                        </div>
                      </div>
                      <div className="mt-1 text-[#888e9e]">
                        {b.address} • {b.phone} • {b.email}
                      </div>

                      {editingBranchId === b.id && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            adminPost(
                              { action: "update_branch", branchId: b.id, ...editBranchForm },
                              `Updated branch "${editBranchForm.branchName}"!`
                            );
                            setEditingBranchId(null);
                          }}
                          className="mt-3 space-y-2 border-t border-white/10 pt-3"
                        >
                          <input
                            required
                            value={editBranchForm.branchName}
                            onChange={(e) =>
                              setEditBranchForm({ ...editBranchForm, branchName: e.target.value })
                            }
                            placeholder="Branch Name"
                            className="input-dark w-full rounded-lg px-2.5 py-1.5 text-xs"
                          />
                          <input
                            required
                            value={editBranchForm.address}
                            onChange={(e) =>
                              setEditBranchForm({ ...editBranchForm, address: e.target.value })
                            }
                            placeholder="Branch Address"
                            className="input-dark w-full rounded-lg px-2.5 py-1.5 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              required
                              value={editBranchForm.branchPhone}
                              onChange={(e) =>
                                setEditBranchForm({ ...editBranchForm, branchPhone: e.target.value })
                              }
                              placeholder="Phone"
                              className="input-dark rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <input
                              required
                              type="email"
                              value={editBranchForm.branchEmail}
                              onChange={(e) =>
                                setEditBranchForm({ ...editBranchForm, branchEmail: e.target.value })
                              }
                              placeholder="Email"
                              className="input-dark rounded-lg px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <input
                              value={editBranchForm.openingTime}
                              onChange={(e) =>
                                setEditBranchForm({ ...editBranchForm, openingTime: e.target.value })
                              }
                              placeholder="10:00"
                              className="input-dark rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <input
                              value={editBranchForm.closingTime}
                              onChange={(e) =>
                                setEditBranchForm({ ...editBranchForm, closingTime: e.target.value })
                              }
                              placeholder="23:00"
                              className="input-dark rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <select
                              value={editBranchForm.branchStatus}
                              onChange={(e) =>
                                setEditBranchForm({ ...editBranchForm, branchStatus: e.target.value })
                              }
                              className="input-dark rounded-lg px-2 py-1.5 text-xs"
                            >
                              <option value="active">Active</option>
                              <option value="coming_soon">Coming Soon</option>
                              <option value="inactive">Inactive</option>
                            </select>
                          </div>
                          <button type="submit" className="btn-gold w-full rounded-lg py-2 text-[11px] uppercase">
                            Save Branch Changes
                          </button>
                        </form>
                      )}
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
