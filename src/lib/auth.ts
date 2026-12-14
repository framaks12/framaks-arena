import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getDb, getUserActiveMembership, getUserLoyaltySummary, ActiveMembershipInfo } from "./db";
import type { UserRole } from "./rules";

export const SESSION_COOKIE_NAME = "framaks_session";

export interface SessionUser {
  id: string;
  member_code: string;
  qr_token: string;
  full_name: string;
  nickname: string | null;
  email: string;
  phone: string;
  role: UserRole;
  status: string;
  branch_id: string | null;
  bio: string | null;
  created_at: string;
  membership: ActiveMembershipInfo;
  loyalty: {
    balance: number;
    total_earned: number;
    total_redeemed: number;
    free_games_available: number;
  };
}

export async function createSession(userId: string): Promise<string> {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(); // 14 days
  db.prepare(
    `INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`
  ).run(token, userId, expiresAt);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });

  return token;
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    const db = getDb();
    db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.member_code, u.qr_token, u.full_name, u.nickname, u.email,
              u.phone, u.role, u.status, u.branch_id, u.bio, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND datetime(s.expires_at) > datetime('now')`
    )
    .get(token) as
    | (Omit<SessionUser, "membership" | "loyalty"> & { role: UserRole })
    | undefined;

  if (!row || row.status !== "active") {
    return null;
  }

  return {
    ...row,
    membership: getUserActiveMembership(row.id),
    loyalty: getUserLoyaltySummary(row.id),
  };
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<SessionUser> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }
  return user;
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain: string, hash: string): boolean {
  return bcrypt.compareSync(plain, hash);
}

export function generateMemberCredentials(dbCount: number): {
  memberCode: string;
  qrToken: string;
} {
  const year = new Date().getFullYear();
  const seq = String(dbCount + 1).padStart(4, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return {
    memberCode: `FA-${year}-${seq}`,
    qrToken: `FRAMAKS:QR:${seq}${rand}`,
  };
}
