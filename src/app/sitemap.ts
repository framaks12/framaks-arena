import type { MetadataRoute } from "next";

const siteUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://arena.framaks.online").replace(
  /\/$/,
  ""
);

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    { path: "", priority: 1.0, changeFrequency: "daily" as const },
    { path: "/membership", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/reservations", priority: 0.9, changeFrequency: "daily" as const },
    { path: "/shop", priority: 0.9, changeFrequency: "weekly" as const },
    { path: "/tournaments", priority: 0.85, changeFrequency: "daily" as const },
    { path: "/leagues", priority: 0.85, changeFrequency: "daily" as const },
    { path: "/players", priority: 0.8, changeFrequency: "daily" as const },
    { path: "/rewards", priority: 0.8, changeFrequency: "weekly" as const },
    { path: "/about", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/contact", priority: 0.7, changeFrequency: "monthly" as const },
    { path: "/register", priority: 0.75, changeFrequency: "monthly" as const },
    { path: "/login", priority: 0.6, changeFrequency: "monthly" as const },
  ];

  const now = new Date();
  return routes.map((r) => ({
    url: `${siteUrl}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}
