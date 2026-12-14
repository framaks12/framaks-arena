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
        | "update_package"
        | "create_branch"
        | "update_branch"
        | "update_table"
        | "create_table"
        | "update_admin_profile"
        | "refund_payment";
      membershipId?: string;
      status?: string;
      userId?: string;
      paymentId?: string;
      // create staff
      fullName?: string;
      nickname?: string;
      email?: string;
      phone?: string;
      password?: string;
      newPassword?: string;
      role?: string;
      // settings
      settings?: Record<string, string>;
      // package update
      packageId?: string;
      packageName?: string;
      priceKsh?: number;
      monthlyCredits?: number;
      tournamentPriority?: string;
      // branch
      branchId?: string;
      branchName?: string;
      address?: string;
      city?: string;
      branchPhone?: string;
      branchEmail?: string;
      openingTime?: string;
      closingTime?: string;
      branchStatus?: string;
      // table
      tableId?: string;
      tableName?: string;
      tableType?: string;
      tableStatus?: string;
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
        "club_name",
        "club_tagline",
        "flagship_name",
        "club_address",
        "club_city",
        "club_phone",
        "club_whatsapp",
        "club_email",
        "instagram_handle",
        "twitter_handle",
        "tiktok_handle",
        "youtube_handle",
        "home_announcement",
        "jersey_price_ksh",
        "jersey_pickup_note",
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
        "mpesa_account_ref",
      ];

      const upsert = db.prepare(
        `INSERT INTO system_settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
      );

      db.transaction(() => {
        for (const [k, v] of Object.entries(body.settings!)) {
          if (allowedKeys.includes(k)) {
            upsert.run(k, String(v ?? "").trim());
          }
        }

        // Keep primary flagship branch automatically synced when club contact/hours change
        const s = body.settings!;
        const updates: string[] = [];
        const params: unknown[] = [];
        if (s.flagship_name) {
          updates.push("name = ?");
          params.push(s.flagship_name.trim());
        }
        if (s.club_address) {
          updates.push("address = ?");
          params.push(s.club_address.trim());
        }
        if (s.club_city) {
          updates.push("city = ?");
          params.push(s.club_city.trim());
        }
        if (s.club_phone) {
          updates.push("phone = ?");
          params.push(s.club_phone.trim());
        }
        if (s.club_email) {
          updates.push("email = ?");
          params.push(s.club_email.trim());
        }
        if (s.opening_time) {
          updates.push("opening_time = ?");
          params.push(s.opening_time.trim());
        }
        if (s.closing_time) {
          updates.push("closing_time = ?");
          params.push(s.closing_time.trim());
        }
        if (updates.length > 0) {
          params.push("branch-nairobi-flagship");
          db.prepare(`UPDATE branches SET ${updates.join(", ")} WHERE id = ?`).run(...params);
        }
      })();

      recordAudit(admin.id, admin.role, "SETTINGS_UPDATED", "system_settings", "global", body.settings);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "update_package") {
      if (!body.packageId || !["free", "bronze", "silver", "gold"].includes(body.packageId)) {
        return NextResponse.json({ error: "Invalid packageId" }, { status: 400 });
      }
      const price = Math.max(0, Math.round(Number(body.priceKsh ?? 0)));
      const credits = Math.max(0, Math.round(Number(body.monthlyCredits ?? 0)));
      const name = body.packageName?.trim();
      const priority = body.tournamentPriority?.trim();

      db.prepare(
        `UPDATE membership_packages
         SET name = COALESCE(?, name),
             price_ksh = ?,
             monthly_credits = ?,
             tournament_priority = COALESCE(?, tournament_priority)
         WHERE id = ?`
      ).run(name || null, price, credits, priority || null, body.packageId);

      recordAudit(admin.id, admin.role, "PACKAGE_UPDATED", "membership_package", body.packageId, {
        name,
        price_ksh: price,
        monthly_credits: credits,
      });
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
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        body.branchName.trim(),
        slug,
        body.address.trim(),
        body.city?.trim() || "Nairobi",
        body.branchPhone.trim(),
        body.branchEmail.trim(),
        body.openingTime?.trim() || "10:00",
        body.closingTime?.trim() || "23:00",
        body.branchStatus || "coming_soon"
      );
      recordAudit(admin.id, admin.role, "BRANCH_CREATED", "branch", id, {
        name: body.branchName,
      });
      return NextResponse.json({ ok: true, id });
    }

    if (body.action === "update_branch") {
      if (!body.branchId || !body.branchName || !body.address || !body.branchPhone || !body.branchEmail) {
        return NextResponse.json({ error: "Fill in all branch fields." }, { status: 400 });
      }
      const status = ["active", "coming_soon", "inactive"].includes(body.branchStatus || "")
        ? body.branchStatus
        : "active";

      db.prepare(
        `UPDATE branches
         SET name = ?, address = ?, city = ?, phone = ?, email = ?, opening_time = ?, closing_time = ?, status = ?
         WHERE id = ?`
      ).run(
        body.branchName.trim(),
        body.address.trim(),
        body.city?.trim() || "Nairobi",
        body.branchPhone.trim(),
        body.branchEmail.trim(),
        body.openingTime?.trim() || "10:00",
        body.closingTime?.trim() || "23:00",
        status,
        body.branchId
      );

      // Sync primary flagship edits back into global club settings too
      if (body.branchId === "branch-nairobi-flagship") {
        const upsert = db.prepare(
          `INSERT INTO system_settings (key, value, updated_at)
           VALUES (?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
        );
        upsert.run("flagship_name", body.branchName.trim());
        upsert.run("club_address", body.address.trim());
        upsert.run("club_city", body.city?.trim() || "Nairobi");
        upsert.run("club_phone", body.branchPhone.trim());
        upsert.run("club_email", body.branchEmail.trim());
        upsert.run("opening_time", body.openingTime?.trim() || "10:00");
        upsert.run("closing_time", body.closingTime?.trim() || "23:00");
      }

      recordAudit(admin.id, admin.role, "BRANCH_UPDATED", "branch", body.branchId, {
        name: body.branchName,
        address: body.address,
        phone: body.branchPhone,
        status,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "update_table") {
      if (!body.tableId || !body.tableName) {
        return NextResponse.json({ error: "Table ID and name required." }, { status: 400 });
      }
      const st = ["available", "occupied", "reserved", "maintenance"].includes(body.tableStatus || "")
        ? body.tableStatus
        : "available";
      db.prepare(
        `UPDATE pool_tables SET name = ?, table_type = ?, status = ? WHERE id = ?`
      ).run(
        body.tableName.trim(),
        body.tableType?.trim() || "Tournament Blue-Felt Slate",
        st,
        body.tableId
      );
      recordAudit(admin.id, admin.role, "TABLE_UPDATED", "pool_table", body.tableId, {
        name: body.tableName,
        status: st,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "create_table") {
      if (!body.tableName) {
        return NextResponse.json({ error: "Enter a name for the new pool table." }, { status: 400 });
      }
      const maxRow = db
        .prepare("SELECT COALESCE(MAX(table_number), 0) as m FROM pool_tables")
        .get() as { m: number };
      const nextNum = maxRow.m + 1;
      const id = `table-${nextNum}`;
      db.prepare(
        `INSERT INTO pool_tables (id, branch_id, table_number, name, table_type, status)
         VALUES (?, 'branch-nairobi-flagship', ?, ?, ?, 'available')`
      ).run(
        id,
        nextNum,
        body.tableName.trim(),
        body.tableType?.trim() || "Tournament Blue-Felt Slate"
      );
      recordAudit(admin.id, admin.role, "TABLE_CREATED", "pool_table", id, {
        table_number: nextNum,
        name: body.tableName,
      });
      return NextResponse.json({ ok: true, id, tableNumber: nextNum });
    }

    if (body.action === "update_admin_profile") {
      if (!body.fullName || body.fullName.trim().length < 2) {
        return NextResponse.json({ error: "Enter your full name." }, { status: 400 });
      }
      const phone = body.phone?.trim()
        ? normalizeKenyanPhone(body.phone) || body.phone.trim()
        : admin.phone;

      if (body.newPassword && body.newPassword.length >= 6) {
        db.prepare(
          `UPDATE users SET full_name = ?, nickname = ?, phone = ?, password_hash = ? WHERE id = ?`
        ).run(
          body.fullName.trim(),
          body.nickname?.trim() || null,
          phone,
          hashPassword(body.newPassword),
          admin.id
        );
      } else {
        db.prepare(
          `UPDATE users SET full_name = ?, nickname = ?, phone = ? WHERE id = ?`
        ).run(body.fullName.trim(), body.nickname?.trim() || null, phone, admin.id);
      }

      recordAudit(admin.id, admin.role, "ADMIN_PROFILE_UPDATED", "user", admin.id, {
        fullName: body.fullName.trim(),
        passwordChanged: Boolean(body.newPassword && body.newPassword.length >= 6),
      });
      return NextResponse.json({ ok: true });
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
