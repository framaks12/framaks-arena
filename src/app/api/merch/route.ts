import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { getDb, getSetting, newId, recordAudit } from "@/lib/db";
import { initiateMerchMpesaStkPush, processMpesaCallback } from "@/lib/mpesa";
import { normalizeKenyanPhone } from "@/lib/rules";

export function getLiveJerseyPriceKsh(): number {
  const n = Number(getSetting("jersey_price_ksh", "2500"));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 2500;
}

const orderSchema = z.object({
  action: z.enum(["create", "confirm_mpesa"]).default("create"),
  size: z.enum(["S", "M", "L", "XL", "XXL"]).optional(),
  customBackName: z.string().max(18, "Back name must be 18 characters or fewer").optional(),
  quantity: z.number().int().min(1).max(10).optional(),
  customerName: z.string().min(2).max(100).optional(),
  customerPhone: z.string().min(9).optional(),
  customerEmail: z.string().email().optional().or(z.literal("")),
  paymentMethod: z.enum(["mpesa", "pay_at_arena"]).optional(),
  // for confirm_mpesa sandbox simulator only
  orderId: z.string().optional(),
  checkoutRequestId: z.string().optional(),
  outcome: z.enum(["success", "cancelled"]).optional(),
});

export async function GET() {
  const db = getDb();
  const user = await getCurrentUser();
  const priceKsh = getLiveJerseyPriceKsh();
  const pickupNote = getSetting("jersey_pickup_note", "Ready for pickup at the Framaks Arena desk");

  const isStaff =
    user && ["super_admin", "pool_attendant", "accountant", "branch_manager"].includes(user.role);

  const orders = isStaff
    ? db
        .prepare("SELECT * FROM merch_orders ORDER BY datetime(created_at) DESC LIMIT 50")
        .all()
    : user
    ? db
        .prepare(
          "SELECT * FROM merch_orders WHERE user_id = ? ORDER BY datetime(created_at) DESC LIMIT 20"
        )
        .all(user.id)
    : [];

  return NextResponse.json({
    product: {
      id: "framaks-pro-jersey",
      name: "Framaks Arena Official Pro Jersey",
      subtitle: "Play • Challenge • Win — Custom Name Sublimated Pool Jersey",
      priceKsh,
      pickupNote,
      sizes: ["S", "M", "L", "XL", "XXL"],
      images: {
        front: "/images/merch/jersey-front.jpg",
        back: "/images/merch/jersey-back.jpg",
        action: "/images/tournament-break.jpg",
      },
      features: [
        "Breathable pro-grade athletic dry-fit sublimation fabric",
        "Official Framaks Arena black, championship gold & emerald colorway",
        "Complimentary custom player name printed on the back (e.g. Frank)",
        "Signature 8-ball sleeve patches & tournament rack lower graphic",
        pickupNote,
      ],
    },
    orders,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order details" },
        { status: 400 }
      );
    }

    const db = getDb();
    const user = await getCurrentUser();

    // ACTION 1: CONFIRM SANDBOX M-PESA PAYMENT (strictly blocked for live Daraja payments)
    if (parsed.data.action === "confirm_mpesa") {
      const order = parsed.data.checkoutRequestId
        ? (db
            .prepare("SELECT * FROM merch_orders WHERE mpesa_checkout_id = ?")
            .get(parsed.data.checkoutRequestId) as
            | { id: string; order_code: string; total_ksh: number; mpesa_checkout_id: string }
            | undefined)
        : (db
            .prepare("SELECT * FROM merch_orders WHERE id = ?")
            .get(parsed.data.orderId) as
            | { id: string; order_code: string; total_ksh: number; mpesa_checkout_id: string }
            | undefined);

      if (!order || !order.mpesa_checkout_id) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }

      const paymentRow = db
        .prepare("SELECT environment FROM mpesa_payments WHERE checkout_request_id = ?")
        .get(order.mpesa_checkout_id) as { environment: string } | undefined;

      if (!paymentRow || paymentRow.environment !== "sandbox") {
        return NextResponse.json(
          { error: "Manual simulation is disabled when live Safaricom Daraja is active." },
          { status: 403 }
        );
      }

      const outcome = parsed.data.outcome || "success";
      const result = processMpesaCallback({
        checkoutRequestId: order.mpesa_checkout_id,
        resultCode: outcome === "success" ? 0 : 1032,
        resultDesc:
          outcome === "success"
            ? "The service request is processed successfully."
            : "Request cancelled by user",
        amountPaid: outcome === "success" ? order.total_ksh : undefined,
        rawBody: { simulated: true, outcome },
      });

      return NextResponse.json({
        ok: result.ok,
        status: outcome === "success" ? "paid" : "failed",
        receipt: result.receipt,
        orderCode: order.order_code,
      });
    }

    // ACTION 2: CREATE NEW JERSEY ORDER (+ LIVE OR SANDBOX M-PESA STK PUSH)
    const size = parsed.data.size || "L";
    const quantity = parsed.data.quantity || 1;
    const customBackName = parsed.data.customBackName?.trim() || null;
    const paymentMethod = parsed.data.paymentMethod || "mpesa";

    const customerName = user ? user.full_name : parsed.data.customerName?.trim() || "";
    const rawPhone = user
      ? parsed.data.customerPhone?.trim() || user.phone
      : parsed.data.customerPhone?.trim() || "";
    const customerEmail = user ? user.email : parsed.data.customerEmail?.trim() || null;

    if (!customerName || !rawPhone) {
      return NextResponse.json(
        { error: "Please enter your name and M-Pesa / contact phone number." },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeKenyanPhone(rawPhone);
    if (paymentMethod === "mpesa" && !normalizedPhone) {
      return NextResponse.json(
        { error: "Enter a valid Kenyan M-Pesa number (e.g. 0712345678)." },
        { status: 400 }
      );
    }

    const jerseyUnitPrice = getLiveJerseyPriceKsh();
    const totalKsh = jerseyUnitPrice * quantity;
    const id = newId("merch");
    const count = (db.prepare("SELECT COUNT(*) as c FROM merch_orders").get() as { c: number }).c;
    const orderCode = `FA-JER-${1001 + count}`;

    db.prepare(
      `INSERT INTO merch_orders
       (id, order_code, user_id, customer_name, customer_phone, customer_email, item_name, size, custom_back_name, quantity, unit_price_ksh, total_ksh, payment_method, payment_status, fulfillment_status)
       VALUES (?, ?, ?, ?, ?, ?, 'Framaks Arena Official Pro Jersey', ?, ?, ?, ?, ?, ?, 'pending', 'pending')`
    ).run(
      id,
      orderCode,
      user?.id || null,
      customerName,
      normalizedPhone || rawPhone,
      customerEmail,
      size,
      customBackName,
      quantity,
      jerseyUnitPrice,
      totalKsh,
      paymentMethod
    );

    if (paymentMethod === "mpesa") {
      try {
        const stk = await initiateMerchMpesaStkPush({
          orderId: id,
          orderCode,
          userId: user?.id || null,
          phoneNumber: normalizedPhone!,
          amountKsh: totalKsh,
          summary: `Official Pro Jersey ${orderCode} (Size ${size}${
            customBackName ? `, Print: ${customBackName}` : ""
          })`,
        });

        return NextResponse.json({
          ok: true,
          order: {
            id,
            orderCode,
            size,
            customBackName,
            quantity,
            totalKsh,
            paymentMethod,
            checkoutRequestId: stk.checkoutRequestId,
            environment: stk.environment,
            isSimulated: stk.isSimulated,
            customerMessage: stk.customerMessage,
            phone: normalizedPhone,
          },
        });
      } catch (stkErr) {
        // Roll back pending order if Safaricom rejected the STK push initiation
        db.prepare("DELETE FROM merch_orders WHERE id = ?").run(id);
        const msg = stkErr instanceof Error ? stkErr.message : "Failed to initiate M-Pesa STK Push";
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    recordAudit(user?.id || null, user?.role || "guest", "MERCH_ORDER_CREATED", "merch_order", id, {
      orderCode,
      size,
      customBackName,
      quantity,
      totalKsh,
      paymentMethod,
    });

    return NextResponse.json({
      ok: true,
      order: {
        id,
        orderCode,
        size,
        customBackName,
        quantity,
        totalKsh,
        paymentMethod,
        isSimulated: false,
        phone: normalizedPhone || rawPhone,
      },
    });
  } catch (err) {
    console.error("Merch order error:", err);
    return NextResponse.json({ error: "Could not place jersey order." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const staff = await requireRole(["super_admin", "pool_attendant", "branch_manager"]);
    const body = (await req.json()) as {
      orderId?: string;
      fulfillmentStatus?: string;
      paymentStatus?: string;
    };
    if (!body.orderId) {
      return NextResponse.json({ error: "orderId required" }, { status: 400 });
    }
    const db = getDb();
    if (body.fulfillmentStatus) {
      const valid = ["pending", "printing", "ready_for_pickup", "delivered"];
      if (!valid.includes(body.fulfillmentStatus)) {
        return NextResponse.json({ error: "Invalid fulfillment status" }, { status: 400 });
      }
      db.prepare("UPDATE merch_orders SET fulfillment_status = ? WHERE id = ?").run(
        body.fulfillmentStatus,
        body.orderId
      );
    }
    if (body.paymentStatus && ["pending", "paid", "failed"].includes(body.paymentStatus)) {
      db.prepare("UPDATE merch_orders SET payment_status = ? WHERE id = ?").run(
        body.paymentStatus,
        body.orderId
      );
    }
    recordAudit(staff.id, staff.role, "MERCH_ORDER_UPDATED", "merch_order", body.orderId, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    return NextResponse.json(
      { error: msg },
      { status: msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 500 }
    );
  }
}
