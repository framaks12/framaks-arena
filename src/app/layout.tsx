import type { Metadata } from "next";
import { Barlow_Condensed, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/AuthContext";
import { SiteConfigProvider } from "@/components/SiteConfigContext";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-barlow-condensed",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://arena.framaks.online";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "FRAMAKS ARENA — Born to Break. Built to Win.",
    template: "%s | FRAMAKS ARENA",
  },
  description:
    "Framaks Arena Pool Club Management, M-Pesa Memberships, Table Reservations, Framaks Rewards Loyalty Programme, Official Pro Jerseys, Tournaments, Leagues & Player Rankings.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: siteUrl,
    siteName: "Framaks Arena",
    title: "FRAMAKS ARENA — Born to Break. Built to Win.",
    description:
      "Championship pool club with 3 tournament tables (10 AM – 11 PM), M-Pesa monthly memberships, Framaks Rewards loyalty points, official club jerseys, and verified rankings.",
    images: [
      {
        url: "/images/hero-arena.jpg",
        width: 1280,
        height: 720,
        alt: "Framaks Arena Championship Pool Club",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "FRAMAKS ARENA — Born to Break. Built to Win.",
    description:
      "Reserve tables, join via M-Pesa, earn Framaks Rewards points, shop official jerseys, and compete in free club tournaments.",
    images: ["/images/hero-arena.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlowCondensed.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-[#070709] text-[#f7f7f9] antialiased">
        <SiteConfigProvider>
          <AuthProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <Footer />
          </AuthProvider>
        </SiteConfigProvider>
      </body>
    </html>
  );
}
