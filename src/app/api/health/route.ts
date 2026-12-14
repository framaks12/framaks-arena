import { NextResponse } from "next/server";
import { getDb, getDbDriver } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const tables = (
      db.prepare("SELECT COUNT(*) as c FROM pool_tables").get() as { c: number }
    ).c;
    const users = (
      db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }
    ).c;
    return NextResponse.json({
      ok: true,
      service: "framaks-arena",
      domain: process.env.NEXT_PUBLIC_APP_URL || "https://arena.framaks.online",
      nodeVersion: process.version,
      sqliteDriver: getDbDriver(),
      tables,
      users,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Database unavailable" },
      { status: 503 }
    );
  }
}
