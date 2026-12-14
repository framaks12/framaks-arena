import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId, recordAudit, recordNotification } from "@/lib/db";
import {
  createSession,
  generateMemberCredentials,
  getCurrentUser,
  hashPassword,
} from "@/lib/auth";
import { normalizeKenyanPhone } from "@/lib/rules";

const registerSchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters").max(100),
  nickname: z.string().max(40).optional(),
  email: z.string().email("Enter a valid email address"),
  phone: z.string().min(9, "Enter a valid phone number"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  assistMode: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid registration details" },
        { status: 400 }
      );
    }

    const { fullName, nickname, email, phone, password, assistMode } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = normalizeKenyanPhone(phone) || phone.replace(/\s+/g, "");

    const db = getDb();
    const existing = db
      .prepare("SELECT id FROM users WHERE lower(email) = ?")
      .get(normalizedEmail);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in instead." },
        { status: 409 }
      );
    }

    const countRow = db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number };
    const { memberCode, qrToken } = generateMemberCredentials(countRow.c);
    const userId = newId("usr");
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO users
       (id, member_code, qr_token, full_name, nickname, email, phone, password_hash, role, status, branch_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'member', 'active', 'branch-nairobi-flagship')`
    ).run(
      userId,
      memberCode,
      qrToken,
      fullName.trim(),
      nickname?.trim() || null,
      normalizedEmail,
      normalizedPhone,
      passwordHash
    );

    recordNotification(
      userId,
      "registration_confirmation",
      "Welcome to Framaks Arena — Your Digital Card is Ready",
      `Welcome ${fullName}! Your Free Member account (${memberCode}) is active. Pay KSh 30 per game or upgrade anytime via M-Pesa for monthly game credits and priority booking. Every completed game earns 1 Framaks Rewards point.`
    );

    const currentStaff = assistMode ? await getCurrentUser() : null;
    recordAudit(
      currentStaff?.id || userId,
      currentStaff?.role || "member",
      assistMode ? "STAFF_REGISTERED_MEMBER" : "MEMBER_REGISTERED",
      "user",
      userId,
      { member_code: memberCode, email: normalizedEmail }
    );

    // Only replace session if the user registered themselves (not staff-assisted registration)
    if (!assistMode) {
      await createSession(userId);
    }

    return NextResponse.json({
      ok: true,
      user: {
        id: userId,
        memberCode,
        qrToken,
        fullName: fullName.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        role: "member",
      },
    });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
