import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, newId } from "@/lib/db";

const contactSchema = z.object({
  name: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().optional(),
  subject: z.string().min(2, "Enter a subject"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid inquiry" },
        { status: 400 }
      );
    }

    const db = getDb();
    db.prepare(
      `INSERT INTO contact_inquiries (id, name, email, phone, subject, message)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      newId("inq"),
      parsed.data.name.trim(),
      parsed.data.email.trim(),
      parsed.data.phone?.trim() || null,
      parsed.data.subject.trim(),
      parsed.data.message.trim()
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not send message" }, { status: 500 });
  }
}
