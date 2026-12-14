import { NextResponse } from "next/server";
import { getDb, getAllSettings } from "@/lib/db";

export async function GET() {
  const db = getDb();
  const packages = db
    .prepare(
      `SELECT id, name, price_ksh, monthly_credits, booking_priority, tournament_priority, badge_color, features_json
       FROM membership_packages
       WHERE is_active = 1
       ORDER BY booking_priority DESC`
    )
    .all() as {
    id: string;
    name: string;
    price_ksh: number;
    monthly_credits: number;
    booking_priority: number;
    tournament_priority: string;
    badge_color: string;
    features_json: string;
  }[];

  const settings = getAllSettings();
  const branches = db.prepare("SELECT * FROM branches ORDER BY status ASC, name ASC").all();
  const tableCount = (
    db.prepare("SELECT COUNT(*) as c FROM pool_tables").get() as { c: number }
  ).c;

  return NextResponse.json({
    packages: packages.map((p) => ({
      ...p,
      features: JSON.parse(p.features_json || "[]") as string[],
    })),
    settings: {
      opening_time: settings.opening_time || "10:00",
      closing_time: settings.closing_time || "23:00",
      walk_in_game_price: Number(settings.walk_in_game_price || 30),
      points_per_game: Number(settings.points_per_game || 1),
      points_for_free_game: Number(settings.points_for_free_game || 30),
      mpesa_mode: settings.mpesa_mode || "sandbox",
      require_membership_approval: settings.require_membership_approval === "1",
      table_count: tableCount,
    },
    branches,
  });
}
