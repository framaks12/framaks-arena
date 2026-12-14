import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { initiateMpesaStkPush } from "@/lib/mpesa";

const stkSchema = z.object({
  packageId: z.enum(["bronze", "silver", "gold"]),
  phoneNumber: z.string().min(9, "Enter your M-Pesa phone number"),
});

export async function POST(req: Request) {
  try {
    const user = await requireAuth();
    const body = await req.json();
    const parsed = stkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid M-Pesa request" },
        { status: 400 }
      );
    }

    const result = await initiateMpesaStkPush({
      userId: user.id,
      packageId: parsed.data.packageId,
      phoneNumber: parsed.data.phoneNumber,
      branchId: user.branch_id,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to initiate STK Push";
    const status = message === "UNAUTHORIZED" ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
