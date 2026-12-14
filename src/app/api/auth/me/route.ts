import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }
  const qrDataUrl = await QRCode.toDataURL(user.qr_token, {
    width: 240,
    margin: 2,
    color: {
      dark: "#0B0B0D",
      light: "#F5E7B8",
    },
  });
  return NextResponse.json({ user, qrDataUrl });
}
