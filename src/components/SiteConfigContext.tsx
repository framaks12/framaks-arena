"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SiteConfig } from "@/lib/site-config";

const DEFAULT_SITE_CONFIG: SiteConfig = {
  clubName: "Framaks Arena",
  tagline: "BORN TO BREAK. BUILT TO WIN.",
  flagshipName: "Framaks Arena — Flagship Club",
  address: "Woodvale Grove, Westlands, Nairobi, Kenya",
  city: "Nairobi",
  phone: "+254 712 880 400",
  whatsapp: "+254 712 880 400",
  email: "arena@framaks.online",
  instagram: "@framaksarena",
  twitter: "@framaksarena",
  tiktok: "@framaksarena",
  youtube: "Framaks TV",
  homeAnnouncement: "",
  openingTime: "10:00",
  closingTime: "23:00",
  hoursDisplay: "10:00 AM – 11:00 PM",
  bookingDurationMinutes: 60,
  cancellationWindowHours: 2,
  walkInGamePrice: 30,
  pointsPerGame: 1,
  pointsForFreeGame: 30,
  jerseyPriceKsh: 2500,
  jerseyPickupNote: "Ready for pickup at the Framaks Arena desk",
  tableCount: 3,
  packages: [
    {
      id: "free",
      name: "Free Member",
      price_ksh: 0,
      monthly_credits: 0,
      booking_priority: 4,
      tournament_priority: "Standard tournament access",
      badge_color: "#9CA3AF",
      features: [
        "Free account registration",
        "Pay KSh 30 per game",
        "Earn Framaks Rewards loyalty points (1 pt/game)",
        "Digital membership card with unique QR code",
        "Free access to tournaments, leagues & rankings",
      ],
    },
    {
      id: "bronze",
      name: "Bronze",
      price_ksh: 3000,
      monthly_credits: 120,
      booking_priority: 3,
      tournament_priority: "Standard registration",
      badge_color: "#CD7F32",
      features: [
        "120 monthly game credits",
        "Standard member booking priority",
        "Earn 1 loyalty point per completed game",
        "Digital QR membership card & dashboard",
        "Free entry to all tournaments & leagues",
      ],
    },
    {
      id: "silver",
      name: "Silver",
      price_ksh: 4500,
      monthly_credits: 180,
      booking_priority: 2,
      tournament_priority: "Priority tournament registration",
      badge_color: "#C0C8D2",
      features: [
        "180 monthly game credits",
        "Second-highest table booking priority",
        "Priority tournament & league registration",
        "Earn 1 loyalty point per completed game",
        "Digital QR card, analytics & priority support",
      ],
    },
    {
      id: "gold",
      name: "Gold",
      price_ksh: 6000,
      monthly_credits: 250,
      booking_priority: 1,
      tournament_priority: "Early VIP tournament registration",
      badge_color: "#D4AF37",
      features: [
        "250 monthly game credits",
        "Highest VIP table booking priority",
        "Early tournament registration & seeding access",
        "Premium Gold member club recognition",
        "Full Framaks Rewards loyalty earnings & perks",
      ],
    },
  ],
};

interface SiteConfigContextValue {
  config: SiteConfig;
  refreshConfig: () => Promise<void>;
}

const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: DEFAULT_SITE_CONFIG,
  refreshConfig: async () => {},
});

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);

  const refreshConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/site-config", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as SiteConfig;
        setConfig(data);
      }
    } catch {
      // keep existing config on transient network error
    }
  }, []);

  useEffect(() => {
    refreshConfig();
  }, [refreshConfig]);

  return (
    <SiteConfigContext.Provider value={{ config, refreshConfig }}>
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
