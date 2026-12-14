import { NextResponse } from "next/server";
import { getPublicSiteConfig } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getPublicSiteConfig();
  return NextResponse.json(config, {
    headers: { "Cache-Control": "no-store" },
  });
}
