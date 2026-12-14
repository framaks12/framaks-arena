import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { fetchDarajaAccessToken, getDarajaConfig } from "@/lib/mpesa";

/**
 * Super Admin Daraja diagnostic route — NEVER exposes any secret values.
 * GET: returns sanitized config status (mode, shortcode, callback URL, whether keys are set).
 * POST: performs a live OAuth handshake test against Safaricom Daraja to verify credentials & connectivity.
 */
export async function GET() {
  try {
    await requireRole(["super_admin"]);
    const cfg = getDarajaConfig();
    return NextResponse.json({
      mode: cfg.mode,
      baseUrl: cfg.baseUrl,
      shortcode: cfg.shortcode,
      partyB: cfg.partyB,
      transactionType: cfg.transactionType,
      callbackUrl: cfg.callbackUrl.replace(/([?&]secret=)[^&]+/, "$1***"),
      hasConsumerKey: cfg.hasConsumerKey,
      hasConsumerSecret: cfg.hasConsumerSecret,
      hasPasskey: cfg.hasPasskey,
      hasCallbackSecret: cfg.hasCallbackSecret,
      isLiveReady: cfg.isLiveReady,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Forbidden";
    return NextResponse.json(
      { error: msg },
      { status: msg === "UNAUTHORIZED" ? 401 : 403 }
    );
  }
}

export async function POST() {
  try {
    await requireRole(["super_admin"]);
    const started = Date.now();
    const { config } = await fetchDarajaAccessToken();
    return NextResponse.json({
      ok: true,
      mode: config.mode,
      baseUrl: config.baseUrl,
      shortcode: config.shortcode,
      transactionType: config.transactionType,
      latencyMs: Date.now() - started,
      message: `Connected to Safaricom Daraja (${config.mode.toUpperCase()}) successfully — OAuth token verified.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Daraja OAuth test failed";
    return NextResponse.json(
      { ok: false, error: msg },
      { status: msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 400 }
    );
  }
}
