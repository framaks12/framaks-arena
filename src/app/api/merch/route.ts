import { NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { getCurrentUser, requireRole } from "@/lib/auth";
import { getDb, newId, recordAudit, recordNotification } from "@/lib/db";
import { normalizeKenyanPhone } from "@/lib/rules";

export const JERSEY_UNIT_PRICE_KSH = 2500;

const orderSchema = z.object({
  action: z.enum(["create", "confirm_mpesa"]).default("create"),
  size: z.enum(["S", "M", "L", "XL", "XXL"]).optional(),
  customBackName: z.string().max(18, "Back name must be 18 characters or fewer").optional(),
  quantity: z.number().int().min(1).max(10).optional(),
  customerName: z.string().min(2).max(100).optional(),
  customerPhone: z.string().min(9).optional(),
  customerEmail: z.string().email().optional().or(z.literal("")),
  paymentMethod: z.enum(["mpesa", "pay_at_arena"]).optional(),
  // for confirm_mpesa sandbox simulator
  orderId: z.string().optional(),
  outcome: z.enum(["success", "cancelled"]).optional(),
});

export async function GET() {
  const db = getDb();
  const user = await getCurrentUser();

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
      priceKsh: JERSEY_UNIT_PRICE_KSH,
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
        "Available for instant M-Pesa checkout & Westlands Arena desk pickup",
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

    // ACTION 1: CONFIRM SANDBOX M-PESA PAYMENT FOR MERCH ORDER
    if (parsed.data.action === "confirm_mpesa") {
      if (!parsed.data.orderId) {
        return NextResponse.json({ error: "orderId required" }, { status: 400 });
      }
      const order = db
        .prepare("SELECT * FROM merch_orders WHERE id = ?")
        .get(parsed.data.orderId) as
        | {
            id: string;
            order_code: string;
            user_id: string | null;
            customer_name: string;
            customer_phone: string;
            total_ksh: number;
            payment_status: string;
            mpesa_checkout_id: string;
            size: string;
            custom_back_name: string | null;
          }
        | undefined;

      if (!order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }
      if (order.payment_status === "paid") {
        return NextResponse.json({ ok: true, alreadyPaid: true, order });
      }

      if (parsed.data.outcome === "cancelled") {
        db.prepare("UPDATE merch_orders SET payment_status = 'failed' WHERE id = ?").run(order.id);
        return NextResponse.json({ ok: true, status: "failed" });
      }

      const receipt = `FM${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

      db.transaction(() => {
        db.prepare(
          `UPDATE merch_orders
           SET payment_status = 'paid',
               mpesa_receipt_number = ?,
               fulfillment_status = 'printing'
           WHERE id = ?`
        ).run(receipt, order.id);

        db.prepare(
          `INSERT INTO mpesa_payments
           (id, user_id, branch_id, phone_number, amount_ksh, checkout_request_id, mpesa_receipt_number, status, payment_method, payment_type, environment, result_desc, completed_at)
           VALUES (?, ?, 'branch-nairobi-flagship', ?, ?, ?, ?, 'completed', 'mpesa', 'merchandise', 'sandbox', ?, datetime('now'))`
        ).run(
          newId("pay"),
          order.user_id,
          order.customer_phone,
          order.total_ksh,
          order.mpesa_checkout_id,
          receipt,
          `Official Pro Jersey Order ${order.order_code} (Size ${order.size}${
            order.custom_back_name ? `, Print: ${order.custom_back_name}` : ""
          })`
        );
      })();

      if (order.user_id) {
        recordNotification(
          order.user_id,
          "merch_order_confirmed",
          `Jersey Order Confirmed — ${order.order_code} (${receipt})`,
          `We received KSh ${order.total_ksh.toLocaleString()} via M-Pesa (Receipt ${receipt}) for your Framaks Arena Pro Jersey (Size ${order.size}${
            order.custom_back_name ? `, Back Name: "${order.custom_back_name}"` : ""
          }). Your order is now queued for custom printing.`
        );
      }

      recordAudit(
        user?.id || order.user_id,
        user?.role || "guest",
        "MERCH_PAYMENT_VERIFIED",
        "merch_order",
        order.id,
        { order_code: order.order_code, receipt, total_ksh: order.total_ksh }
      );

      return NextResponse.json({
        ok: true,
        status: "paid",
        receipt,
        orderCode: order.order_code,
      });
    }

    // ACTION 2: CREATE NEW JERSEY ORDER
    const size = parsed.data.size || "L";
    const quantity = parsed.data.quantity || 1;
    const customBackName = parsed.data.customBackName?.trim() || null;
    const paymentMethod = parsed.data.paymentMethod || "mpesa";

    const customerName = user ? user.full_name : parsed.data.customerName?.trim() || "";
    const rawPhone = user ? parsed.data.customerPhone?.trim() || user.phone : parsed.data.customerPhone?.trim() || "";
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

    const totalKsh = JERSEY_UNIT_PRICE_KSH * quantity;
    const id = newId("merch");
    const count = (db.prepare("SELECT COUNT(*) as c FROM merch_orders").get() as { c: number }).c;
    const orderCode = `FA-JER-${1001 + count}`;
    const checkoutId = `ws_CO_MERCH_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

    db.prepare(
      `INSERT INTO merch_orders
       (id, order_code, user_id, customer_name, customer_phone, customer_email, item_name, size, custom_back_name, quantity, unit_price_ksh, total_ksh, payment_method, payment_status, mpesa_checkout_id, fulfillment_status)
       VALUES (?, ?, ?, ?, ?, ?, 'Framaks Arena Official Pro Jersey', ?, ?, ?, ?, ?, ?, 'pending', ?, 'pending')`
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
      JERSEY_UNIT_PRICE_KSH,
      totalKsh,
      paymentMethod,
      checkoutId
    );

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
        checkoutId,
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
