import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getDb, recordAudit } from "@/lib/db";

export async function PATCH(req: Request) {
  try {
    const staff = await requireRole(["pool_attendant", "super_admin", "branch_manager"]);
    const body = (await req.json()) as { tableId?: string; status?: string };
    const allowed = ["available", "occupied", "reserved", "maintenance"];
    if (!body.tableId || !body.status || !allowed.includes(body.status)) {
      return NextResponse.json({ error: "Invalid tableId or status" }, { status: 400 });
    }
    const db = getDb();
    db.prepare("UPDATE pool_tables SET status = ? WHERE id = ?").run(
      body.status,
      body.tableId
    );
    recordAudit(staff.id, staff.role, "TABLE_STATUS_UPDATED", "pool_table", body.tableId, {
      status: body.status,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    return NextResponse.json(
      { error: msg },
      { status: msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : 500 }
    );
  }
}
