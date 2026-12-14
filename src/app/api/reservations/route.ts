import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  getDb,
  getSetting,
  newId,
  recordAudit,
  recordNotification,
} from "@/lib/db";
import {
  generateHourlySlots,
  MembershipTier,
  normalizeKenyanPhone,
  PRIORITY_RANK,
} from "@/lib/rules";

const createReservationSchema = z.object({
  tableId: z.string().min(1),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format"),
  startTime: z.string().regex(/^\d{2}:00$/, "Invalid start time"),
  guestName: z.string().min(2).max(100).optional(),
  guestPhone: z.string().min(9).optional(),
  guestEmail: z.string().email().optional().or(z.literal("")),
  notes: z.string().max(300).optional(),
});

export async function GET(req: Request) {
  const db = getDb();
  const user = await getCurrentUser();
  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || new Date().toISOString().slice(0, 10);

  const openTime = getSetting("opening_time", "10:00");
  const closeTime = getSetting("closing_time", "23:00");
  const slots = generateHourlySlots(openTime, closeTime);

  const tables = db
    .prepare("SELECT * FROM pool_tables ORDER BY table_number ASC")
    .all();

  const dayReservations = db
    .prepare(
      `SELECT r.*, t.table_number, t.name as table_name
       FROM reservations r
       JOIN pool_tables t ON t.id = r.table_id
       WHERE r.booking_date = ? AND r.status NOT IN ('cancelled', 'no_show')
       ORDER BY r.start_time ASC, r.priority_rank ASC`
    )
    .all(date);

  const myReservations = user
    ? db
        .prepare(
          `SELECT r.*, t.table_number, t.name as table_name
           FROM reservations r
           JOIN pool_tables t ON t.id = r.table_id
           WHERE r.user_id = ?
           ORDER BY r.booking_date DESC, r.start_time DESC
           LIMIT 30`
        )
        .all(user.id)
    : [];

  return NextResponse.json({
    date,
    openTime,
    closeTime,
    cancellationWindowHours: Number(getSetting("cancellation_window_hours", "2")),
    tables,
    slots,
    dayReservations,
    myReservations,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createReservationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reservation request" },
        { status: 400 }
      );
    }

    const user = await getCurrentUser();
    const db = getDb();
    const { tableId, bookingDate, startTime, guestName, guestPhone, guestEmail, notes } =
      parsed.data;

    const table = db
      .prepare("SELECT * FROM pool_tables WHERE id = ?")
      .get(tableId) as
      | { id: string; branch_id: string; table_number: number; name: string; status: string }
      | undefined;

    if (!table) {
      return NextResponse.json({ error: "Selected pool table not found." }, { status: 404 });
    }
    if (table.status === "maintenance") {
      return NextResponse.json(
        { error: "This table is currently under maintenance." },
        { status: 400 }
      );
    }

    const openTime = getSetting("opening_time", "10:00");
    const closeTime = getSetting("closing_time", "23:00");
    const validSlots = generateHourlySlots(openTime, closeTime);
    const matchingSlot = validSlots.find((s) => s.start === startTime);
    if (!matchingSlot) {
      return NextResponse.json(
        { error: `Bookings are only available between ${openTime} and ${closeTime}.` },
        { status: 400 }
      );
    }

    // Strict double-booking prevention!
    const existing = db
      .prepare(
        `SELECT id FROM reservations
         WHERE table_id = ? AND booking_date = ? AND start_time = ?
           AND status IN ('confirmed', 'checked_in')`
      )
      .get(tableId, bookingDate, startTime);

    if (existing) {
      return NextResponse.json(
        { error: "That table and time slot is already booked. Please choose another table or hour." },
        { status: 409 }
      );
    }

    const finalName = user ? user.full_name : guestName?.trim() || "";
    const rawPhone = user ? user.phone : guestPhone?.trim() || "";
    const finalEmail = user ? user.email : guestEmail?.trim() || null;

    if (!finalName || !rawPhone) {
      return NextResponse.json(
        { error: "Please provide your full name and phone number to reserve a table." },
        { status: 400 }
      );
    }

    const finalPhone = normalizeKenyanPhone(rawPhone) || rawPhone;
    const priorityTier: MembershipTier = user
      ? (user.membership.package_id as MembershipTier)
      : "non_member";
    const priorityRank = PRIORITY_RANK[priorityTier] ?? 5;

    const id = newId("res");
    db.prepare(
      `INSERT INTO reservations
       (id, branch_id, table_id, user_id, guest_name, guest_phone, guest_email,
        booking_date, start_time, end_time, priority_tier, priority_rank, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)`
    ).run(
      id,
      table.branch_id,
      table.id,
      user?.id || null,
      finalName,
      finalPhone,
      finalEmail,
      bookingDate,
      matchingSlot.start,
      matchingSlot.end,
      priorityTier,
      priorityRank,
      notes?.trim() || null
    );

    if (user) {
      recordNotification(
        user.id,
        "reservation_confirmation",
        `Table ${table.table_number} Reserved — ${bookingDate} at ${matchingSlot.label}`,
        `Your reservation for ${table.name} on ${bookingDate} (${matchingSlot.label}) is confirmed with ${priorityTier.toUpperCase()} priority. Note: No game credits are deducted on booking — credits apply only when a game is completed.`
      );
    }

    recordAudit(
      user?.id || null,
      user?.role || "guest",
      "RESERVATION_CREATED",
      "reservation",
      id,
      { table_number: table.table_number, bookingDate, startTime, priorityTier }
    );

    return NextResponse.json({
      ok: true,
      reservation: {
        id,
        tableNumber: table.table_number,
        tableName: table.name,
        bookingDate,
        startTime: matchingSlot.start,
        endTime: matchingSlot.end,
        priorityTier,
        status: "confirmed",
      },
    });
  } catch (err) {
    console.error("Reservation error:", err);
    return NextResponse.json({ error: "Could not create reservation." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Please log in to manage reservations." }, { status: 401 });
    }
    const body = (await req.json()) as {
      reservationId?: string;
      status?: string;
    };

    if (!body.reservationId || !body.status) {
      return NextResponse.json({ error: "Missing reservationId or status" }, { status: 400 });
    }

    const db = getDb();
    const resRow = db
      .prepare("SELECT * FROM reservations WHERE id = ?")
      .get(body.reservationId) as
      | { id: string; user_id: string | null; table_id: string; status: string }
      | undefined;

    if (!resRow) {
      return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
    }

    const isStaff = ["super_admin", "pool_attendant", "branch_manager"].includes(user.role);
    if (!isStaff && resRow.user_id !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (!isStaff && body.status !== "cancelled") {
      return NextResponse.json({ error: "Members can only cancel their own reservations." }, { status: 403 });
    }

    const allowedStatuses = ["confirmed", "checked_in", "completed", "cancelled", "no_show"];
    if (!allowedStatuses.includes(body.status)) {
      return NextResponse.json({ error: "Invalid reservation status" }, { status: 400 });
    }

    db.prepare("UPDATE reservations SET status = ? WHERE id = ?").run(
      body.status,
      resRow.id
    );

    if (body.status === "checked_in") {
      db.prepare("UPDATE pool_tables SET status = 'occupied' WHERE id = ?").run(resRow.table_id);
    }

    recordAudit(user.id, user.role, "RESERVATION_UPDATED", "reservation", resRow.id, {
      newStatus: body.status,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Reservation update error:", err);
    return NextResponse.json({ error: "Failed to update reservation" }, { status: 500 });
  }
}
