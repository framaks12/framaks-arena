import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, recordAudit } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { normalizeKenyanPhone } from "@/lib/rules";

const loginSchema = z.object({
  identifier: z.string().min(2, "Enter your email, phone, or member code"),
  password: z.string().min(1, "Enter your password"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const { identifier, password } = parsed.data;
    const clean = identifier.trim();
    const normPhone = normalizeKenyanPhone(clean);

    const db = getDb();
    const user = db
      .prepare(
        `SELECT id, member_code, full_name, email, phone, password_hash, role, status
         FROM users
         WHERE lower(email) = lower(?) OR upper(member_code) = upper(?) OR phone = ?`
      )
      .get(clean, clean, normPhone || clean) as
      | {
          id: string;
          member_code: string;
          full_name: string;
          email: string;
          phone: string;
          password_hash: string;
          role: string;
          status: string;
        }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email/member code or password." },
        { status: 401 }
      );
    }

    if (user.status !== "active") {
      return NextResponse.json(
        { error: "This account is suspended. Please contact Framaks Arena administration." },
        { status: 403 }
      );
    }

    await createSession(user.id);
    recordAudit(user.id, user.role, "USER_LOGIN", "user", user.id, {
      email: user.email,
    });

    const redirectTo =
      user.role === "super_admin"
        ? "/admin"
        : user.role === "pool_attendant"
        ? "/attendant"
        : "/dashboard";

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        memberCode: user.member_code,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
      },
      redirectTo,
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
