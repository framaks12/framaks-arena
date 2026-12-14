import { NextResponse } from "next/server";
import { generateMemberCredentials, hashPassword, requireRole } from "@/lib/auth";
import { getDb, newId, recordAudit, recordNotification } from "@/lib/db";
import { normalizeKenyanPhone } from "@/lib/rules";

export async function POST(req: Request) {
  try {
    const admin = await requireRole(["super_admin"]);
    const body = (await req.json()) as {
      action:
        | "membership_status"
        | "user_status"
        | "create_staff"
        | "update_settings"
        | "create_branch"
        | "refund_payment";
      membershipId?: string;
      status?: string;
      userId?: string;
      paymentId?: string;
      // create staff
      fullName?: string;
      email?: string;
      phone?: string;
      password?: string;
      role?: string;
      // settings
      settings?: Record<string, string>;
      // branch
      branchName?: string;
      address?: string;
      city?: string;
      branchPhone?: string;
      branchEmail?: string;
    };

    const db = getDb();

    if (body.action === "membership_status") {
      if (!body.membershipId || !body.status) {
        return NextResponse.json({ error: "Missing membershipId or status" }, { status: 400 });
      }
      const allowed = ["active", "suspended", "rejected", "expired"];
      if (!allowed.includes(body.status)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }

      const mem = db
        .prepare("SELECT * FROM memberships WHERE id = ?")
        .get(body.membershipId) as
        | { id: string; user_id: string; package_id: string; credits_allocated: number; credits_remaining: number; status: string }
        | undefined;
      if (!mem) {
        return NextResponse.json({ error: "Membership not found" }, { status: 404 });
      }

      const nextCredits =
        body.status === "active" && mem.status === "pending_approval"
          ? mem.credits_allocated
          : mem.credits_remaining;

      db.prepare(
        `UPDATE memberships SET status = ?, credits_remaining = ?, approved_by = ? WHERE id = ?`
      ).run(body.status, nextCredits, admin.id, mem.id);

      recordNotification(
        mem.user_id,
        "membership_update",
        `Membership Status Updated: ${body.status.toUpperCase()}`,
        `Your Framaks Arena ${mem.package_id.toUpperCase()} membership has been marked as ${body.status.toUpperCase()} by club administration.`
      );

      recordAudit(admin.id, admin.role, "MEMBERSHIP_STATUS_CHANGED", "membership", mem.id, {
        from: mem.status,
        to: body.status,
        credits_remaining: nextCredits,
      });

      return NextResponse.json({ ok: true });
    }

    if (body.action === "user_status") {
      if (!body.userId || !body.status || !["active", "suspended"].includes(body.status)) {
        return NextResponse.json({ error: "Invalid userId or status" }, { status: 400 });
      }
      if (body.userId === admin.id) {
        return NextResponse.json({ error: "Cannot suspend your own Super Admin account." }, { status: 400 });
      }
      db.prepare("UPDATE users SET status = ? WHERE id = ?").run(body.status, body.userId);
      if (body.status === "suspended") {
        db.prepare("DELETE FROM sessions WHERE user_id = ?").run(body.userId);
      }
      recordAudit(admin.id, admin.role, "USER_STATUS_CHANGED", "user", body.userId, {
        status: body.status,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "create_staff") {
      if (!body.fullName || !body.email || !body.phone || !body.password || !body.role) {
        return NextResponse.json({ error: "All staff account fields are required." }, { status: 400 });
      }
      const validRoles = [
        "pool_attendant",
        "super_admin",
        "tournament_manager",
        "accountant",
        "branch_manager",
      ];
      if (!validRoles.includes(body.role)) {
        return NextResponse.json({ error: "Invalid staff role" }, { status: 400 });
      }
      const email = body.email.trim().toLowerCase();
      const exists = db.prepare("SELECT id FROM users WHERE lower(email) = ?").get(email);
      if (exists) {
        return NextResponse.json({ error: "A user with this email already exists." }, { status: 409 });
      }
      const count = (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c;
      const { memberCode, qrToken } = generateMemberCredentials(count);
      const staffCode = memberCode.replace("FA-", "FA-STF-");
      const id = newId("staff");

      db.prepare(
        `INSERT INTO users
         (id, member_code, qr_token, full_name, email, phone, password_hash, role, status, branch_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 'branch-nairobi-flagship')`
      ).run(
        id,
        staffCode,
        qrToken,
        body.fullName.trim(),
        email,
        normalizeKenyanPhone(body.phone) || body.phone,
        hashPassword(body.password),
        body.role
      );

      recordAudit(admin.id, admin.role, "STAFF_ACCOUNT_CREATED", "user", id, {
        role: body.role,
        email,
      });
      return NextResponse.json({ ok: true, id });
    }

    if (body.action === "update_settings" && body.settings) {
      const allowedKeys = [
        "require_membership_approval",
        "opening_time",
        "closing_time",
        "booking_duration_minutes",
        "cancellation_window_hours",
        "deposit_required",
        "walk_in_game_price",
        "points_per_game",
        "points_for_free_game",
        "match_confirmation_roles",
        "mpesa_mode",
        "mpesa_shortcode",
      ];

      const upsert = db.prepare(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      );

      db.transaction(() => {
        for (const [k, v] of Object.entries(body.settings!)) {
          if (allowedKeys.includes(k)) {
            upsert.run(k, String(v));
          }
        }
      })();

      recordAudit(admin.id, admin.role, "SETTINGS_UPDATED", "system_settings", "global", body.settings);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "create_branch") {
      if (!body.branchName || !body.address || !body.branchPhone || !body.branchEmail) {
        return NextResponse.json({ error: "Fill in all branch fields." }, { status: 400 });
      }
      const id = newId("branch");
      const slug =
        body.branchName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "") +
        "-" +
        Math.random().toString(36).slice(2, 5);
      db.prepare(
        `INSERT INTO branches (id, name, slug, address, city, phone, email, opening_time, closing_time, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, '10:00', '23:00', 'coming_soon')`
      ).run(
        id,
        body.branchName.trim(),
        slug,
        body.address.trim(),
        body.city?.trim() || "Nairobi",
        body.branchPhone.trim(),
        body.branchEmail.trim()
      );
      recordAudit(admin.id, admin.role, "BRANCH_CREATED", "branch", id, {
        name: body.branchName,
      });
      return NextResponse.json({ ok: true, id });
    }

    if (body.action === "refund_payment" && body.paymentId) {
      db.prepare(
        `UPDATE mpesa_payments SET status = 'refunded', result_desc = 'Refunded by Super Admin' WHERE id = ?`
      ).run(body.paymentId);
      recordAudit(admin.id, admin.role, "PAYMENT_REFUNDED", "mpesa_payment", body.paymentId, {});
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported admin action" }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Action failed";
    return NextResponse.json(
      { error: msg },
      { status: msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 400 }
    );
  }
}
