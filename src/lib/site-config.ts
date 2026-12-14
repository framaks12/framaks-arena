import { getAllSettings, getDb } from "./db";
import { formatHour12 } from "./rules";

export interface PublicPackageConfig {
  id: "free" | "bronze" | "silver" | "gold";
  name: string;
  price_ksh: number;
  monthly_credits: number;
  booking_priority: number;
  tournament_priority: string;
  badge_color: string;
  features: string[];
}

export interface SiteConfig {
  clubName: string;
  tagline: string;
  flagshipName: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  instagram: string;
  twitter: string;
  tiktok: string;
  youtube: string;
  homeAnnouncement: string;
  openingTime: string;
  closingTime: string;
  hoursDisplay: string;
  bookingDurationMinutes: number;
  cancellationWindowHours: number;
  walkInGamePrice: number;
  pointsPerGame: number;
  pointsForFreeGame: number;
  jerseyPriceKsh: number;
  jerseyPickupNote: string;
  tableCount: number;
  packages: PublicPackageConfig[];
}

function formatTimeRange(open24: string, close24: string): string {
  const oh = parseInt(open24.split(":")[0] || "10", 10);
  const ch = parseInt(close24.split(":")[0] || "23", 10);
  return `${formatHour12(oh)} – ${formatHour12(ch)}`;
}

export function getPublicSiteConfig(): SiteConfig {
  const db = getDb();
  const s = getAllSettings();

  const openingTime = s.opening_time || "10:00";
  const closingTime = s.closing_time || "23:00";

  const rawPkgs = db
    .prepare(
      `SELECT id, name, price_ksh, monthly_credits, booking_priority, tournament_priority, badge_color, features_json
       FROM membership_packages
       WHERE is_active = 1
       ORDER BY booking_priority DESC`
    )
    .all() as {
    id: "free" | "bronze" | "silver" | "gold";
    name: string;
    price_ksh: number;
    monthly_credits: number;
    booking_priority: number;
    tournament_priority: string;
    badge_color: string;
    features_json: string;
  }[];

  const tableCount = (
    db.prepare("SELECT COUNT(*) as c FROM pool_tables").get() as { c: number }
  ).c;

  return {
    clubName: s.club_name || "Framaks Arena",
    tagline: s.club_tagline || "BORN TO BREAK. BUILT TO WIN.",
    flagshipName: s.flagship_name || "Framaks Arena — Flagship Club",
    address: s.club_address || "Woodvale Grove, Westlands, Nairobi, Kenya",
    city: s.club_city || "Nairobi",
    phone: s.club_phone || "+254 712 880 400",
    whatsapp: s.club_whatsapp || s.club_phone || "+254 712 880 400",
    email: s.club_email || "arena@framaks.online",
    instagram: s.instagram_handle || "@framaksarena",
    twitter: s.twitter_handle || "@framaksarena",
    tiktok: s.tiktok_handle || "@framaksarena",
    youtube: s.youtube_handle || "Framaks TV",
    homeAnnouncement: s.home_announcement || "",
    openingTime,
    closingTime,
    hoursDisplay: formatTimeRange(openingTime, closingTime),
    bookingDurationMinutes: Number(s.booking_duration_minutes || 60),
    cancellationWindowHours: Number(s.cancellation_window_hours || 2),
    walkInGamePrice: Number(s.walk_in_game_price || 30),
    pointsPerGame: Number(s.points_per_game || 1),
    pointsForFreeGame: Number(s.points_for_free_game || 30),
    jerseyPriceKsh: Number(s.jersey_price_ksh || 2500),
    jerseyPickupNote: s.jersey_pickup_note || "Ready for pickup at the Framaks Arena desk",
    tableCount,
    packages: rawPkgs.map((p) => ({
      id: p.id,
      name: p.name,
      price_ksh: p.price_ksh,
      monthly_credits: p.monthly_credits,
      booking_priority: p.booking_priority,
      tournament_priority: p.tournament_priority,
      badge_color: p.badge_color,
      features: JSON.parse(p.features_json || "[]") as string[],
    })),
  };
}
