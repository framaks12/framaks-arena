import bcrypt from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createRequire } from "module";

export interface DbStatement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): unknown;
}

export interface DbClient {
  pragma(sql: string): unknown;
  exec(sql: string): unknown;
  prepare(sql: string): DbStatement;
  transaction<T extends (...args: unknown[]) => unknown>(fn: T): T;
}

type SqliteDriverName = "better-sqlite3" | "node:sqlite";

const globalForDb = globalThis as unknown as {
  __framaksDb?: DbClient;
  __framaksDbDriver?: SqliteDriverName;
};

function getDatabasePath(): string {
  const configured = process.env.DATABASE_PATH || "./data/framaks-arena.db";
  return path.isAbsolute(configured)
    ? configured
    : path.join(/*turbopackIgnore: true*/ process.cwd(), configured);
}

function normalizeSqlParam(value: unknown): string | number | bigint | Uint8Array | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  return String(value);
}

function runtimeRequire(moduleName: string): unknown {
  const dynamicReq = createRequire(path.join(/*turbopackIgnore: true*/ process.cwd(), "package.json"));
  return dynamicReq(moduleName);
}

function loadNodeSqliteModule(): {
  DatabaseSync: new (filename: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      get(...args: unknown[]): Record<string, unknown> | undefined;
      all(...args: unknown[]): Record<string, unknown>[];
      run(...args: unknown[]): unknown;
    };
  };
} {
  const proc = process as unknown as {
    getBuiltinModule?: (id: string) => unknown;
  };
  const builtinId = ["node", "sqlite"].join(":");
  if (typeof proc.getBuiltinModule === "function") {
    const mod = proc.getBuiltinModule(builtinId);
    if (mod) return mod as ReturnType<typeof loadNodeSqliteModule>;
  }
  return runtimeRequire(builtinId) as ReturnType<typeof loadNodeSqliteModule>;
}

function createNodeSqliteAdapter(dbPath: string): DbClient {
  const { DatabaseSync } = loadNodeSqliteModule();

  const raw = new DatabaseSync(dbPath);
  let txDepth = 0;

  return {
    pragma(sql: string) {
      raw.exec(`PRAGMA ${sql}`);
    },
    exec(sql: string) {
      raw.exec(sql);
    },
    prepare(sql: string): DbStatement {
      const stmt = raw.prepare(sql);
      return {
        get(...params: unknown[]) {
          const row = stmt.get(...params.map(normalizeSqlParam));
          return row ? { ...row } : undefined;
        },
        all(...params: unknown[]) {
          const rows = stmt.all(...params.map(normalizeSqlParam));
          return rows.map((r) => ({ ...r }));
        },
        run(...params: unknown[]) {
          return stmt.run(...params.map(normalizeSqlParam));
        },
      };
    },
    transaction<T extends (...args: unknown[]) => unknown>(fn: T): T {
      const wrapped = (...args: unknown[]) => {
        const isNested = txDepth > 0;
        const savepoint = `sp_framaks_${txDepth}`;
        raw.exec(isNested ? `SAVEPOINT ${savepoint}` : "BEGIN");
        txDepth += 1;
        try {
          const result = fn(...args);
          txDepth -= 1;
          raw.exec(isNested ? `RELEASE SAVEPOINT ${savepoint}` : "COMMIT");
          return result;
        } catch (err) {
          txDepth -= 1;
          try {
            raw.exec(
              isNested
                ? `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`
                : "ROLLBACK"
            );
          } catch {
            // ignore rollback cleanup error
          }
          throw err;
        }
      };
      return wrapped as T;
    },
  };
}

function openSqliteClient(dbPath: string): { db: DbClient; driver: SqliteDriverName } {
  const forcedDriver = (process.env.SQLITE_DRIVER || "").trim().toLowerCase();

  if (forcedDriver !== "node" && forcedDriver !== "node:sqlite") {
    try {
      const pkgName = ["better", "sqlite3"].join("-");
      const BetterSqlite3 = runtimeRequire(pkgName) as new (filename: string) => DbClient;
      const instance = new BetterSqlite3(dbPath);
      return { db: instance, driver: "better-sqlite3" };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn(
        `[Framaks DB] better-sqlite3 native addon unavailable (${reason}); falling back to Node.js 22 built-in node:sqlite on ${dbPath}`
      );
    }
  }

  return { db: createNodeSqliteAdapter(dbPath), driver: "node:sqlite" };
}

export function getDbDriver(): SqliteDriverName {
  if (!globalForDb.__framaksDbDriver) {
    getDb();
  }
  return globalForDb.__framaksDbDriver || "node:sqlite";
}

export function getDb(): DbClient {
  if (globalForDb.__framaksDb) {
    return globalForDb.__framaksDb;
  }

  const dbPath = getDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const { db, driver } = openSqliteClient(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  initSchema(db);
  seedIfEmpty(db);

  globalForDb.__framaksDb = db;
  globalForDb.__framaksDbDriver = driver;
  return db;
}

function initSchema(db: DbClient) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS branches (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Nairobi',
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      opening_time TEXT NOT NULL DEFAULT '10:00',
      closing_time TEXT NOT NULL DEFAULT '23:00',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS membership_packages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price_ksh INTEGER NOT NULL DEFAULT 0,
      monthly_credits INTEGER NOT NULL DEFAULT 0,
      booking_priority INTEGER NOT NULL,
      tournament_priority TEXT NOT NULL,
      badge_color TEXT NOT NULL DEFAULT '#D4AF37',
      features_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      member_code TEXT UNIQUE NOT NULL,
      qr_token TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      nickname TEXT,
      email TEXT UNIQUE NOT NULL,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      branch_id TEXT REFERENCES branches(id),
      bio TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS memberships (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      package_id TEXT NOT NULL REFERENCES membership_packages(id),
      status TEXT NOT NULL DEFAULT 'active',
      credits_allocated INTEGER NOT NULL DEFAULT 0,
      credits_remaining INTEGER NOT NULL DEFAULT 0,
      starts_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      payment_id TEXT,
      approved_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mpesa_payments (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id),
      membership_id TEXT REFERENCES memberships(id),
      package_id TEXT REFERENCES membership_packages(id),
      branch_id TEXT REFERENCES branches(id),
      phone_number TEXT NOT NULL,
      amount_ksh INTEGER NOT NULL,
      checkout_request_id TEXT UNIQUE NOT NULL,
      merchant_request_id TEXT,
      mpesa_receipt_number TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      payment_method TEXT NOT NULL DEFAULT 'mpesa',
      payment_type TEXT NOT NULL DEFAULT 'subscription',
      environment TEXT NOT NULL DEFAULT 'sandbox',
      result_desc TEXT,
      raw_callback_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pool_tables (
      id TEXT PRIMARY KEY,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      table_number INTEGER NOT NULL,
      name TEXT NOT NULL,
      table_type TEXT NOT NULL DEFAULT '9ft Tournament Slate',
      status TEXT NOT NULL DEFAULT 'available',
      UNIQUE(branch_id, table_number)
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      table_id TEXT NOT NULL REFERENCES pool_tables(id),
      user_id TEXT REFERENCES users(id),
      guest_name TEXT NOT NULL,
      guest_phone TEXT NOT NULL,
      guest_email TEXT,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      priority_tier TEXT NOT NULL DEFAULT 'non_member',
      priority_rank INTEGER NOT NULL DEFAULT 5,
      status TEXT NOT NULL DEFAULT 'confirmed',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS games (
      id TEXT PRIMARY KEY,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      table_id TEXT NOT NULL REFERENCES pool_tables(id),
      reservation_id TEXT REFERENCES reservations(id),
      idempotency_key TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'in_progress',
      player1_type TEXT NOT NULL,
      player1_user_id TEXT REFERENCES users(id),
      player1_name TEXT NOT NULL,
      player1_credits_deducted INTEGER NOT NULL DEFAULT 0,
      player1_cash_ksh INTEGER NOT NULL DEFAULT 0,
      player1_points_awarded INTEGER NOT NULL DEFAULT 0,
      player2_type TEXT NOT NULL,
      player2_user_id TEXT REFERENCES users(id),
      player2_name TEXT NOT NULL,
      player2_credits_deducted INTEGER NOT NULL DEFAULT 0,
      player2_cash_ksh INTEGER NOT NULL DEFAULT 0,
      player2_points_awarded INTEGER NOT NULL DEFAULT 0,
      winner_side TEXT,
      payment_method TEXT NOT NULL DEFAULT 'credits',
      recorded_by TEXT REFERENCES users(id),
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS loyalty_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT REFERENCES games(id),
      type TEXT NOT NULL,
      points INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      description TEXT NOT NULL,
      created_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS competitions (
      id TEXT PRIMARY KEY,
      branch_id TEXT NOT NULL REFERENCES branches(id),
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      format TEXT NOT NULL,
      entry_fee_ksh INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'registration_open',
      start_date TEXT NOT NULL,
      end_date TEXT,
      max_players INTEGER NOT NULL DEFAULT 16,
      prize_description TEXT NOT NULL,
      description TEXT NOT NULL,
      champion_user_id TEXT REFERENCES users(id),
      created_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS competition_registrations (
      id TEXT PRIMARY KEY,
      competition_id TEXT NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seed INTEGER,
      priority_tier TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'registered',
      registered_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(competition_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS competition_matches (
      id TEXT PRIMARY KEY,
      competition_id TEXT NOT NULL REFERENCES competitions(id) ON DELETE CASCADE,
      round_number INTEGER NOT NULL DEFAULT 1,
      round_name TEXT NOT NULL,
      match_order INTEGER NOT NULL DEFAULT 1,
      table_id TEXT REFERENCES pool_tables(id),
      player1_id TEXT REFERENCES users(id),
      player2_id TEXT REFERENCES users(id),
      player1_score INTEGER NOT NULL DEFAULT 0,
      player2_score INTEGER NOT NULL DEFAULT 0,
      winner_id TEXT REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'scheduled',
      scheduled_at TEXT,
      confirmed_by TEXT REFERENCES users(id),
      confirmed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      channel TEXT NOT NULL DEFAULT 'email',
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES users(id),
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_inquiries (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS merch_orders (
      id TEXT PRIMARY KEY,
      order_code TEXT UNIQUE NOT NULL,
      user_id TEXT REFERENCES users(id),
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_email TEXT,
      item_name TEXT NOT NULL DEFAULT 'Framaks Arena Official Pro Jersey',
      size TEXT NOT NULL,
      custom_back_name TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price_ksh INTEGER NOT NULL DEFAULT 2500,
      total_ksh INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'mpesa',
      payment_status TEXT NOT NULL DEFAULT 'pending',
      mpesa_checkout_id TEXT UNIQUE,
      mpesa_receipt_number TEXT UNIQUE,
      fulfillment_status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_payments_user ON mpesa_payments(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_reservations_slot ON reservations(table_id, booking_date, start_time);
    CREATE INDEX IF NOT EXISTS idx_games_table ON games(table_id, status);
    CREATE INDEX IF NOT EXISTS idx_loyalty_user ON loyalty_transactions(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_comp_matches ON competition_matches(competition_id, status);
    CREATE INDEX IF NOT EXISTS idx_merch_orders_user ON merch_orders(user_id, created_at);
  `);
}

function isoDaysOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function seedMerchIfEmpty(db: DbClient) {
  const count = (
    db.prepare("SELECT COUNT(*) as c FROM merch_orders").get() as { c: number }
  ).c;
  if (count > 0) return;

  const userExists = db.prepare("SELECT id FROM users WHERE id = 'user-gold-1'").get();
  if (!userExists) return;

  db.prepare(
    `INSERT INTO merch_orders
     (id, order_code, user_id, customer_name, customer_phone, customer_email, item_name, size, custom_back_name, quantity, unit_price_ksh, total_ksh, payment_method, payment_status, mpesa_checkout_id, mpesa_receipt_number, fulfillment_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Framaks Arena Official Pro Jersey', ?, ?, ?, 2500, ?, 'mpesa', 'paid', ?, ?, ?, ?)`
  ).run(
    "merch-seed-1",
    "FA-JER-1001",
    "user-gold-1",
    "Brian Ochieng",
    "254711234567",
    "brian@framaks.online",
    "L",
    "Sniper",
    1,
    2500,
    "ws_CO_MERCH_SEED_1",
    "SLK9MR2501",
    "ready_for_pickup",
    isoDaysOffset(-3)
  );

  db.prepare(
    `INSERT INTO merch_orders
     (id, order_code, user_id, customer_name, customer_phone, customer_email, item_name, size, custom_back_name, quantity, unit_price_ksh, total_ksh, payment_method, payment_status, mpesa_checkout_id, mpesa_receipt_number, fulfillment_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Framaks Arena Official Pro Jersey', ?, ?, ?, 2500, ?, 'mpesa', 'paid', ?, ?, ?, ?)`
  ).run(
    "merch-seed-2",
    "FA-JER-1002",
    "user-silver-1",
    "Faith Njeri",
    "254721456789",
    "faith@framaks.online",
    "M",
    "Faith",
    1,
    2500,
    "ws_CO_MERCH_SEED_2",
    "SLK9MR2502",
    "printing",
    isoDaysOffset(-1)
  );

  // Record in mpesa_payments as 'merchandise' income if not yet recorded
  const payExists = db.prepare("SELECT id FROM mpesa_payments WHERE id = 'pay-merch-seed-1'").get();
  if (!payExists) {
    db.prepare(
      `INSERT INTO mpesa_payments
       (id, user_id, branch_id, phone_number, amount_ksh, checkout_request_id, mpesa_receipt_number, status, payment_method, payment_type, environment, result_desc, created_at, completed_at)
       VALUES (?, ?, 'branch-nairobi-flagship', ?, 2500, ?, ?, 'completed', 'mpesa', 'merchandise', 'sandbox', 'Official Pro Jersey (FA-JER-1001)', ?, ?)`
    ).run("pay-merch-seed-1", "user-gold-1", "254711234567", "ws_CO_MERCH_SEED_1", "SLK9MR2501", isoDaysOffset(-3), isoDaysOffset(-3));
    db.prepare(
      `INSERT INTO mpesa_payments
       (id, user_id, branch_id, phone_number, amount_ksh, checkout_request_id, mpesa_receipt_number, status, payment_method, payment_type, environment, result_desc, created_at, completed_at)
       VALUES (?, ?, 'branch-nairobi-flagship', ?, 2500, ?, ?, 'completed', 'mpesa', 'merchandise', 'sandbox', 'Official Pro Jersey (FA-JER-1002)', ?, ?)`
    ).run("pay-merch-seed-2", "user-silver-1", "254721456789", "ws_CO_MERCH_SEED_2", "SLK9MR2502", isoDaysOffset(-1), isoDaysOffset(-1));
  }
}

function ensureDefaultSettingsAndMigrations(db: DbClient) {
  // Update seeded Super Admin name to Franklin Makamba on existing databases safely
  db.prepare(
    `UPDATE users SET full_name = 'Franklin Makamba' WHERE id = 'user-super-admin' AND full_name = 'Francis Makau'`
  ).run();

  // Ensure all live-editable club settings exist on both fresh & upgraded databases
  const defaults: [string, string][] = [
    ["club_name", "Framaks Arena"],
    ["club_tagline", "BORN TO BREAK. BUILT TO WIN."],
    ["flagship_name", "Framaks Arena — Flagship Club"],
    ["club_address", "Woodvale Grove, Westlands, Nairobi, Kenya"],
    ["club_city", "Nairobi"],
    ["club_phone", "+254 712 880 400"],
    ["club_whatsapp", "+254 712 880 400"],
    ["club_email", "arena@framaks.online"],
    ["instagram_handle", "@framaksarena"],
    ["twitter_handle", "@framaksarena"],
    ["tiktok_handle", "@framaksarena"],
    ["youtube_handle", "Framaks TV"],
    ["home_announcement", ""],
    ["jersey_price_ksh", "2500"],
    ["jersey_pickup_note", "Ready for pickup at the Framaks Arena desk"],
    ["require_membership_approval", "0"],
    ["opening_time", "10:00"],
    ["closing_time", "23:00"],
    ["booking_duration_minutes", "60"],
    ["cancellation_window_hours", "2"],
    ["deposit_required", "0"],
    ["walk_in_game_price", "30"],
    ["points_per_game", "1"],
    ["points_for_free_game", "30"],
    ["match_confirmation_roles", "super_admin,pool_attendant"],
    ["mpesa_mode", process.env.MPESA_MODE || "sandbox"],
    ["mpesa_shortcode", process.env.MPESA_SHORTCODE || "174379"],
    ["mpesa_account_ref", "FRAMAKS ARENA"],
  ];

  const insertIgnore = db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)`
  );
  for (const [k, v] of defaults) {
    insertIgnore.run(k, v);
  }
}

function seedIfEmpty(db: DbClient) {
  const branchCount = (
    db.prepare("SELECT COUNT(*) as count FROM branches").get() as { count: number }
  ).count;
  if (branchCount > 0) {
    db.prepare(
      `UPDATE users SET email = REPLACE(email, '@framaksarena.co.ke', '@framaks.online') WHERE email LIKE '%@framaksarena.co.ke'`
    ).run();
    db.prepare(
      `UPDATE branches SET email = REPLACE(email, '@framaksarena.co.ke', '@framaks.online') WHERE email LIKE '%@framaksarena.co.ke'`
    ).run();
    ensureDefaultSettingsAndMigrations(db);
    seedMerchIfEmpty(db);
    return;
  }

  const tx = db.transaction(() => {
    // 1. Branches (Multi-branch ready!)
    const mainBranchId = "branch-nairobi-flagship";
    db.prepare(
      `INSERT INTO branches (id, name, slug, address, city, phone, email, opening_time, closing_time, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      mainBranchId,
      "Framaks Arena — Flagship Club",
      "nairobi-flagship",
      "Woodvale Grove, Westlands, Nairobi, Kenya",
      "Nairobi",
      "+254 712 880 400",
      "arena@framaks.online",
      "10:00",
      "23:00",
      "active"
    );

    db.prepare(
      `INSERT INTO branches (id, name, slug, address, city, phone, email, opening_time, closing_time, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "branch-kilimani-expansion",
      "Framaks Arena — Kilimani Lounge",
      "kilimani-lounge",
      "Argwings Kodhek Rd, Kilimani, Nairobi",
      "Nairobi",
      "+254 712 880 401",
      "kilimani@framaks.online",
      "10:00",
      "23:00",
      "coming_soon"
    );

    // 2. System Settings (Matches Section 18 confirmed defaults)
    const settings: [string, string][] = [
      ["require_membership_approval", "0"],
      ["opening_time", "10:00"],
      ["closing_time", "23:00"],
      ["booking_duration_minutes", "60"],
      ["cancellation_window_hours", "2"],
      ["deposit_required", "0"],
      ["walk_in_game_price", "30"],
      ["points_per_game", "1"],
      ["points_for_free_game", "30"],
      ["match_confirmation_roles", "super_admin,pool_attendant"],
      ["mpesa_mode", process.env.MPESA_MODE || "sandbox"],
      ["mpesa_shortcode", process.env.MPESA_SHORTCODE || "174379"],
      ["mpesa_account_ref", "FRAMAKS ARENA"],
      ["club_tagline", "BORN TO BREAK. BUILT TO WIN."],
    ];
    const insertSetting = db.prepare(
      "INSERT INTO system_settings (key, value) VALUES (?, ?)"
    );
    for (const [k, v] of settings) insertSetting.run(k, v);

    // 3. Membership Packages (Exact spec Section 4)
    const insertPkg = db.prepare(
      `INSERT INTO membership_packages
       (id, name, price_ksh, monthly_credits, booking_priority, tournament_priority, badge_color, features_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertPkg.run(
      "free",
      "Free Member",
      0,
      0,
      4,
      "Standard tournament access",
      "#9CA3AF",
      JSON.stringify([
        "Free account registration",
        "Pay KSh 30 per game",
        "Earn Framaks Rewards loyalty points (1 pt/game)",
        "Digital membership card with unique QR code",
        "Free access to tournaments, leagues & rankings",
      ])
    );
    insertPkg.run(
      "bronze",
      "Bronze",
      3000,
      120,
      3,
      "Standard registration",
      "#CD7F32",
      JSON.stringify([
        "120 monthly game credits (KSh 25/game value)",
        "Standard member booking priority",
        "Earn 1 loyalty point per completed game",
        "Digital QR membership card & dashboard",
        "Free entry to all tournaments & leagues",
      ])
    );
    insertPkg.run(
      "silver",
      "Silver",
      4500,
      180,
      2,
      "Priority tournament registration",
      "#C0C8D2",
      JSON.stringify([
        "180 monthly game credits (KSh 25/game value)",
        "Second-highest table booking priority",
        "Priority tournament & league registration",
        "Earn 1 loyalty point per completed game",
        "Digital QR card, analytics & priority support",
      ])
    );
    insertPkg.run(
      "gold",
      "Gold",
      6000,
      250,
      1,
      "Early VIP tournament registration",
      "#D4AF37",
      JSON.stringify([
        "250 monthly game credits (KSh 24/game value)",
        "Highest VIP table booking priority",
        "Early tournament registration & seeding access",
        "Premium Gold member club recognition",
        "Full Framaks Rewards loyalty earnings & perks",
      ])
    );

    // 4. Exactly 3 Pool Tables (Per user confirmation!)
    const insertTable = db.prepare(
      `INSERT INTO pool_tables (id, branch_id, table_number, name, table_type, status)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertTable.run(
      "table-1",
      mainBranchId,
      1,
      "Table 1 — Championship Slate",
      "9ft Diamond Pro-Am Slate",
      "available"
    );
    insertTable.run(
      "table-2",
      mainBranchId,
      2,
      "Table 2 — Arena Center",
      "9ft Diamond Pro-Am Slate",
      "occupied"
    );
    insertTable.run(
      "table-3",
      mainBranchId,
      3,
      "Table 3 — Gold Match Table",
      "9ft Broadcast Match Slate",
      "reserved"
    );

    // 5. Users (Super Admin, Pool Attendant, and 8 Competitive Members)
    const adminHash = bcrypt.hashSync("Admin@2026!", 10);
    const staffHash = bcrypt.hashSync("Staff@2026!", 10);
    const memberHash = bcrypt.hashSync("Member@2026!", 10);

    const insertUser = db.prepare(
      `INSERT INTO users
       (id, member_code, qr_token, full_name, nickname, email, phone, password_hash, role, status, branch_id, bio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    );

    const users = [
      {
        id: "user-super-admin",
        code: "FA-ADMIN-001",
        qr: "FRAMAKS:QR:ADMIN001",
        name: "Franklin Makamba",
        nick: "The Founder",
        email: "admin@framaks.online",
        phone: "254712880400",
        hash: adminHash,
        role: "super_admin",
        bio: "Club Director & Super Administrator at Framaks Arena.",
      },
      {
        id: "user-attendant-1",
        code: "FA-STAFF-001",
        qr: "FRAMAKS:QR:STAFF001",
        name: "Grace Wanjiku",
        nick: "Table Marshal",
        email: "attendant@framaks.online",
        phone: "254722104512",
        hash: staffHash,
        role: "pool_attendant",
        bio: "Senior Pool Attendant & Match Referee.",
      },
      {
        id: "user-gold-1",
        code: "FA-2026-0001",
        qr: "FRAMAKS:QR:0001GOLD",
        name: "Brian Ochieng",
        nick: "The Sniper",
        email: "brian@framaks.online",
        phone: "254711234567",
        hash: memberHash,
        role: "member",
        bio: "Defending Westlands 8-Ball Champion. Known for surgical break-and-runs.",
      },
      {
        id: "user-gold-2",
        code: "FA-2026-0002",
        qr: "FRAMAKS:QR:0002GOLD",
        name: "Kevin Kamau",
        nick: "Ice Cue",
        email: "kevin@framaks.online",
        phone: "254720345678",
        hash: memberHash,
        role: "member",
        bio: "Precision safety specialist and two-time monthly finalist.",
      },
      {
        id: "user-silver-1",
        code: "FA-2026-0003",
        qr: "FRAMAKS:QR:0003SILV",
        name: "Faith Njeri",
        nick: "Queen of Slate",
        email: "faith@framaks.online",
        phone: "254721456789",
        hash: memberHash,
        role: "member",
        bio: "Top-ranked tactical player in the Framaks Premier League.",
      },
      {
        id: "user-silver-2",
        code: "FA-2026-0004",
        qr: "FRAMAKS:QR:0004SILV",
        name: "Dennis Mutua",
        nick: "Power Break",
        email: "dennis@framaks.online",
        phone: "254723567890",
        hash: memberHash,
        role: "member",
        bio: "Fast-paced attacking 8-ball contender with lethal bank shots.",
      },
      {
        id: "user-bronze-1",
        code: "FA-2026-0005",
        qr: "FRAMAKS:QR:0005BRNZ",
        name: "Samuel Kipchoge",
        nick: "Rift Chalk",
        email: "samuel@framaks.online",
        phone: "254724678901",
        hash: memberHash,
        role: "member",
        bio: "Consistent league climber and weekly shootout regular.",
      },
      {
        id: "user-bronze-2",
        code: "FA-2026-0006",
        qr: "FRAMAKS:QR:0006BRNZ",
        name: "Mercy Achieng",
        nick: "Velvet Cue",
        email: "mercy@framaks.online",
        phone: "254725789012",
        hash: memberHash,
        role: "member",
        bio: "Rising Bronze tier competitor focused on positional cue control.",
      },
      {
        id: "user-free-1",
        code: "FA-2026-0007",
        qr: "FRAMAKS:QR:0007FREE",
        name: "Collins Otieno",
        nick: "Golden Rack",
        email: "collins@framaks.online",
        phone: "254726890123",
        hash: memberHash,
        role: "member",
        bio: "Weekend warrior racking up Framaks Rewards points every Friday.",
      },
      {
        id: "user-free-2",
        code: "FA-2026-0008",
        qr: "FRAMAKS:QR:0008FREE",
        name: "Amina Hassan",
        nick: "Coastal Cut",
        email: "amina@framaks.online",
        phone: "254727901234",
        hash: memberHash,
        role: "member",
        bio: "Sharp cut-shot specialist competing in open club brackets.",
      },
    ];

    for (const u of users) {
      insertUser.run(
        u.id,
        u.code,
        u.qr,
        u.name,
        u.nick,
        u.email,
        u.phone,
        u.hash,
        u.role,
        mainBranchId,
        u.bio
      );
    }

    // 6. Active & Historical Memberships + M-Pesa Payments
    const insertMembership = db.prepare(
      `INSERT INTO memberships
       (id, user_id, package_id, status, credits_allocated, credits_remaining, starts_at, expires_at, payment_id, approved_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertPayment = db.prepare(
      `INSERT INTO mpesa_payments
       (id, user_id, membership_id, package_id, branch_id, phone_number, amount_ksh, checkout_request_id, merchant_request_id, mpesa_receipt_number, status, payment_method, payment_type, environment, result_desc, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const subs = [
      { mId: "mem-gold-1", pId: "pay-1", uId: "user-gold-1", pkg: "gold", price: 6000, alloc: 250, rem: 194, phone: "254711234567", receipt: "SLK9FA8201", daysAgo: 8 },
      { mId: "mem-gold-2", pId: "pay-2", uId: "user-gold-2", pkg: "gold", price: 6000, alloc: 250, rem: 212, phone: "254720345678", receipt: "SLK8FA7719", daysAgo: 12 },
      { mId: "mem-silver-1", pId: "pay-3", uId: "user-silver-1", pkg: "silver", price: 4500, alloc: 180, rem: 138, phone: "254721456789", receipt: "SLK7FA6522", daysAgo: 6 },
      { mId: "mem-silver-2", pId: "pay-4", uId: "user-silver-2", pkg: "silver", price: 4500, alloc: 180, rem: 151, phone: "254723567890", receipt: "SLK6FA5340", daysAgo: 15 },
      { mId: "mem-bronze-1", pId: "pay-5", uId: "user-bronze-1", pkg: "bronze", price: 3000, alloc: 120, rem: 89, phone: "254724678901", receipt: "SLK5FA4418", daysAgo: 5 },
      { mId: "mem-bronze-2", pId: "pay-6", uId: "user-bronze-2", pkg: "bronze", price: 3000, alloc: 120, rem: 104, phone: "254725789012", receipt: "SLK4FA3309", daysAgo: 3 },
    ];

    for (const s of subs) {
      const started = isoDaysOffset(-s.daysAgo);
      const expires = isoDaysOffset(30 - s.daysAgo);
      insertMembership.run(
        s.mId,
        s.uId,
        s.pkg,
        "active",
        s.alloc,
        s.rem,
        started,
        expires,
        s.pId,
        "user-super-admin"
      );
      insertPayment.run(
        s.pId,
        s.uId,
        s.mId,
        s.pkg,
        mainBranchId,
        s.phone,
        s.price,
        `ws_CO_SEED_${s.pId}`,
        `MR_SEED_${s.pId}`,
        s.receipt,
        "completed",
        "mpesa",
        "subscription",
        "sandbox",
        "The service request is processed successfully.",
        started,
        started
      );
    }

    // One expired Bronze membership for Collins (so he's now Free Member with preserved loyalty points!)
    insertMembership.run(
      "mem-expired-1",
      "user-free-1",
      "bronze",
      "expired",
      120,
      14,
      isoDaysOffset(-45),
      isoDaysOffset(-15),
      "pay-expired-1",
      "user-super-admin"
    );
    insertPayment.run(
      "pay-expired-1",
      "user-free-1",
      "mem-expired-1",
      "bronze",
      mainBranchId,
      "254726890123",
      3000,
      "ws_CO_SEED_EXPIRED_1",
      "MR_SEED_EXPIRED_1",
      "SLK1FA0912",
      "completed",
      "mpesa",
      "subscription",
      "sandbox",
      "The service request is processed successfully.",
      isoDaysOffset(-45),
      isoDaysOffset(-45)
    );

    // One failed M-Pesa payment for financial reporting realism
    insertPayment.run(
      "pay-failed-1",
      "user-free-2",
      null,
      "silver",
      mainBranchId,
      "254727901234",
      4500,
      "ws_CO_SEED_FAILED_1",
      "MR_SEED_FAILED_1",
      null,
      "failed",
      "mpesa",
      "subscription",
      "sandbox",
      "DS timeout user cannot be reached",
      isoDaysOffset(-2),
      null
    );

    // Walk-in cash & M-Pesa game receipts
    insertPayment.run(
      "pay-walkin-1",
      null,
      null,
      null,
      mainBranchId,
      "254700112233",
      60,
      "CASH_SEED_001",
      null,
      null,
      "completed",
      "cash",
      "walk_in_game",
      "production",
      "Walk-in vs Walk-in (2 x KSh 30)",
      isoDaysOffset(-1),
      isoDaysOffset(-1)
    );
    insertPayment.run(
      "pay-walkin-2",
      "user-free-1",
      null,
      null,
      mainBranchId,
      "254726890123",
      30,
      "CASH_SEED_002",
      null,
      null,
      "completed",
      "cash",
      "walk_in_game",
      "production",
      "Free member game fee (KSh 30)",
      isoDaysOffset(0),
      isoDaysOffset(0)
    );

    // 7. Reservations for Today & Tomorrow on our 3 Tables (10:00 to 23:00)
    const today = dateOffset(0);
    const tomorrow = dateOffset(1);
    const insertRes = db.prepare(
      `INSERT INTO reservations
       (id, branch_id, table_id, user_id, guest_name, guest_phone, guest_email, booking_date, start_time, end_time, priority_tier, priority_rank, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertRes.run(
      "res-1",
      mainBranchId,
      "table-3",
      "user-gold-1",
      "Brian Ochieng",
      "254711234567",
      "brian@framaks.online",
      today,
      "18:00",
      "19:00",
      "gold",
      1,
      "confirmed",
      "Gold VIP practice session before Monthly Championship"
    );
    insertRes.run(
      "res-2",
      mainBranchId,
      "table-1",
      "user-silver-1",
      "Faith Njeri",
      "254721456789",
      "faith@framaks.online",
      today,
      "19:00",
      "20:00",
      "silver",
      2,
      "confirmed",
      "League warm-up match"
    );
    insertRes.run(
      "res-3",
      mainBranchId,
      "table-2",
      "user-bronze-1",
      "Samuel Kipchoge",
      "254724678901",
      "samuel@framaks.online",
      tomorrow,
      "17:00",
      "18:00",
      "bronze",
      3,
      "confirmed",
      "Evening rack with friends"
    );
    insertRes.run(
      "res-4",
      mainBranchId,
      "table-1",
      null,
      "Victor Mwangi (Guest)",
      "254799112233",
      "victor@example.com",
      tomorrow,
      "14:00",
      "15:00",
      "non_member",
      5,
      "confirmed",
      "First visit to Framaks Arena"
    );

    // 8. Daily Games & Loyalty Transactions
    const insertGame = db.prepare(
      `INSERT INTO games
       (id, branch_id, table_id, idempotency_key, status,
        player1_type, player1_user_id, player1_name, player1_credits_deducted, player1_cash_ksh, player1_points_awarded,
        player2_type, player2_user_id, player2_name, player2_credits_deducted, player2_cash_ksh, player2_points_awarded,
        winner_side, payment_method, recorded_by, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Active game on Table 2 right now
    insertGame.run(
      "game-live-1",
      mainBranchId,
      "table-2",
      "seed-game-live-1",
      "in_progress",
      "paid_member",
      "user-gold-2",
      "Kevin Kamau",
      0,
      0,
      0,
      "paid_member",
      "user-silver-2",
      "Dennis Mutua",
      0,
      0,
      0,
      null,
      "credits",
      "user-attendant-1",
      isoDaysOffset(0),
      null
    );

    // Completed games
    insertGame.run(
      "game-1",
      mainBranchId,
      "table-1",
      "seed-game-1",
      "completed",
      "paid_member",
      "user-gold-1",
      "Brian Ochieng",
      1,
      0,
      1,
      "paid_member",
      "user-silver-1",
      "Faith Njeri",
      1,
      0,
      1,
      "player1",
      "credits",
      "user-attendant-1",
      isoDaysOffset(-1),
      isoDaysOffset(-1)
    );
    insertGame.run(
      "game-2",
      mainBranchId,
      "table-3",
      "seed-game-2",
      "completed",
      "paid_member",
      "user-bronze-1",
      "Samuel Kipchoge",
      1,
      0,
      1,
      "free_member",
      "user-free-1",
      "Collins Otieno",
      0,
      30,
      1,
      "player1",
      "mixed",
      "user-attendant-1",
      isoDaysOffset(0),
      isoDaysOffset(0)
    );
    insertGame.run(
      "game-3",
      mainBranchId,
      "table-2",
      "seed-game-3",
      "completed",
      "walk_in",
      null,
      "Walk-in Guest A",
      0,
      30,
      0,
      "walk_in",
      null,
      "Walk-in Guest B",
      0,
      30,
      0,
      "player2",
      "cash",
      "user-attendant-1",
      isoDaysOffset(-1),
      isoDaysOffset(-1)
    );

    // Loyalty ledgers (Collins has 34 points — ready to test 30-point free game redemption! Brian has 68 points!)
    const insertLoyalty = db.prepare(
      `INSERT INTO loyalty_transactions
       (id, user_id, game_id, type, points, balance_after, description, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const loyaltySeeds = [
      ["loy-1", "user-gold-1", null, "earned", 56, 56, "Completed 56 verified club games (Season 1)", "user-attendant-1", isoDaysOffset(-10)],
      ["loy-2", "user-gold-1", null, "redeemed", -30, 26, "Redeemed 30 points for 1 Free Game (KSh 30)", "user-gold-1", isoDaysOffset(-5)],
      ["loy-3", "user-gold-1", "game-1", "earned", 12, 38, "Completed 12 verified club games this week", "user-attendant-1", isoDaysOffset(-1)],
      ["loy-4", "user-gold-2", null, "earned", 42, 42, "Completed 42 verified club games", "user-attendant-1", isoDaysOffset(-4)],
      ["loy-5", "user-silver-1", "game-1", "earned", 35, 35, "Completed 35 verified club games", "user-attendant-1", isoDaysOffset(-1)],
      ["loy-6", "user-silver-2", null, "earned", 28, 28, "Completed 28 verified club games", "user-attendant-1", isoDaysOffset(-3)],
      ["loy-7", "user-bronze-1", "game-2", "earned", 31, 31, "Completed 31 verified club games", "user-attendant-1", isoDaysOffset(0)],
      ["loy-8", "user-bronze-2", null, "earned", 19, 19, "Completed 19 verified club games", "user-attendant-1", isoDaysOffset(-2)],
      ["loy-9", "user-free-1", "game-2", "earned", 34, 34, "Preserved lifetime points (never expire after Bronze expiry)", "user-attendant-1", isoDaysOffset(0)],
      ["loy-10", "user-free-2", null, "earned", 14, 14, "Completed 14 verified club games", "user-attendant-1", isoDaysOffset(-2)],
    ];
    for (const l of loyaltySeeds) {
      insertLoyalty.run(...l);
    }

    // 9. Competitions: Monthly Championship (Single Elimination), Premier Pool League (Round Robin), and Completed Weekly Shootout
    const insertComp = db.prepare(
      `INSERT INTO competitions
       (id, branch_id, name, slug, type, format, entry_fee_ksh, status, start_date, end_date, max_players, prize_description, description, champion_user_id, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertComp.run(
      "comp-monthly-dec",
      mainBranchId,
      "Framaks Gold Cup — Monthly Championship",
      "framaks-gold-cup-monthly",
      "tournament",
      "single_elimination",
      "in_progress",
      dateOffset(-2),
      dateOffset(5),
      8,
      "KSh 25,000 Prize Purse + Championship Trophy + Gold Hall Banner",
      "Our flagship monthly 8-ball knockout tournament. Free entry for all registered Framaks Arena members. Race to 5 racks on championship slate tables.",
      null,
      "user-super-admin"
    );

    insertComp.run(
      "comp-premier-league",
      mainBranchId,
      "Framaks Premier Pool League — Season 4",
      "framaks-premier-league-s4",
      "league",
      "pool_league",
      "in_progress",
      dateOffset(-21),
      dateOffset(25),
      16,
      "KSh 50,000 League Purse + Player of the Season Jacket",
      "Full round-robin club league played across Tables 1–3. Verified league wins count directly toward official Framaks Arena Player Rankings.",
      null,
      "user-super-admin"
    );

    insertComp.run(
      "comp-weekly-open",
      mainBranchId,
      "Friday Night Break-Off — Weekly Shootout",
      "friday-night-break-off",
      "tournament",
      "weekly_tournament",
      "registration_open",
      dateOffset(4),
      dateOffset(4),
      16,
      "KSh 8,000 Winner Pot + 100 Bonus Credits",
      "High-energy Friday night knockout under the gold lights. Early registration priority for Gold & Silver members. Free entry for all members.",
      null,
      "user-super-admin"
    );

    insertComp.run(
      "comp-nov-classic",
      mainBranchId,
      "November Arena Classic Championship",
      "november-arena-classic",
      "tournament",
      "single_elimination",
      "completed",
      dateOffset(-28),
      dateOffset(-24),
      8,
      "KSh 20,000 + Engraved Championship Cue Case",
      "Completed club knockout championship featuring Nairobi's sharpest cueists.",
      "user-gold-1",
      "user-super-admin"
    );

    // Registrations
    const insertCompReg = db.prepare(
      `INSERT INTO competition_registrations (id, competition_id, user_id, seed, priority_tier, status)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const eightPlayers = [
      { id: "user-gold-1", tier: "gold" },
      { id: "user-gold-2", tier: "gold" },
      { id: "user-silver-1", tier: "silver" },
      { id: "user-silver-2", tier: "silver" },
      { id: "user-bronze-1", tier: "bronze" },
      { id: "user-bronze-2", tier: "bronze" },
      { id: "user-free-1", tier: "free" },
      { id: "user-free-2", tier: "free" },
    ];
    eightPlayers.forEach((p, idx) => {
      insertCompReg.run(`reg-m-${idx}`, "comp-monthly-dec", p.id, idx + 1, p.tier, "registered");
      insertCompReg.run(`reg-l-${idx}`, "comp-premier-league", p.id, idx + 1, p.tier, "registered");
      insertCompReg.run(`reg-n-${idx}`, "comp-nov-classic", p.id, idx + 1, p.tier, p.id === "user-gold-1" ? "champion" : "eliminated");
    });
    // 3 early registrations for upcoming Friday Weekly Shootout
    insertCompReg.run("reg-w-1", "comp-weekly-open", "user-gold-1", 1, "gold", "registered");
    insertCompReg.run("reg-w-2", "comp-weekly-open", "user-silver-1", 2, "silver", "registered");
    insertCompReg.run("reg-w-3", "comp-weekly-open", "user-bronze-1", 3, "bronze", "registered");

    // Competition Matches (Verified results drive Rankings & Leaderboards!)
    const insertMatch = db.prepare(
      `INSERT INTO competition_matches
       (id, competition_id, round_number, round_name, match_order, table_id, player1_id, player2_id, player1_score, player2_score, winner_id, status, scheduled_at, confirmed_by, confirmed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // Monthly Championship — Quarterfinals completed, Semis scheduled!
    insertMatch.run("m-dec-qf1", "comp-monthly-dec", 1, "Quarter-Finals", 1, "table-3", "user-gold-1", "user-free-2", 5, 2, "user-gold-1", "completed", isoDaysOffset(-2), "user-super-admin", isoDaysOffset(-2));
    insertMatch.run("m-dec-qf2", "comp-monthly-dec", 1, "Quarter-Finals", 2, "table-1", "user-silver-1", "user-bronze-2", 5, 3, "user-silver-1", "completed", isoDaysOffset(-2), "user-attendant-1", isoDaysOffset(-2));
    insertMatch.run("m-dec-qf3", "comp-monthly-dec", 1, "Quarter-Finals", 3, "table-2", "user-gold-2", "user-free-1", 5, 1, "user-gold-2", "completed", isoDaysOffset(-1), "user-attendant-1", isoDaysOffset(-1));
    insertMatch.run("m-dec-qf4", "comp-monthly-dec", 1, "Quarter-Finals", 4, "table-3", "user-silver-2", "user-bronze-1", 4, 5, "user-bronze-1", "completed", isoDaysOffset(-1), "user-super-admin", isoDaysOffset(-1));
    insertMatch.run("m-dec-sf1", "comp-monthly-dec", 2, "Semi-Finals", 1, "table-3", "user-gold-1", "user-silver-1", 0, 0, null, "scheduled", isoDaysOffset(1), null, null);
    insertMatch.run("m-dec-sf2", "comp-monthly-dec", 2, "Semi-Finals", 2, "table-2", "user-gold-2", "user-bronze-1", 0, 0, null, "scheduled", isoDaysOffset(1), null, null);
    insertMatch.run("m-dec-fin", "comp-monthly-dec", 3, "Final", 1, "table-3", null, null, 0, 0, null, "scheduled", isoDaysOffset(3), null, null);

    // Premier League Verified Matches (rich standings & weekly/monthly leaderboard data)
    const leagueMatches: [string, number, string, number, string, string, string, number, number, string | null, string, number][] = [
      ["m-lg-1", 1, "Matchday 1", 1, "table-1", "user-gold-1", "user-gold-2", 5, 3, "user-gold-1", "completed", -18],
      ["m-lg-2", 1, "Matchday 1", 2, "table-2", "user-silver-1", "user-silver-2", 5, 2, "user-silver-1", "completed", -18],
      ["m-lg-3", 1, "Matchday 1", 3, "table-3", "user-bronze-1", "user-bronze-2", 5, 4, "user-bronze-1", "completed", -17],
      ["m-lg-4", 1, "Matchday 1", 4, "table-1", "user-free-1", "user-free-2", 5, 3, "user-free-1", "completed", -17],
      ["m-lg-5", 2, "Matchday 2", 1, "table-3", "user-gold-1", "user-silver-1", 5, 4, "user-gold-1", "completed", -11],
      ["m-lg-6", 2, "Matchday 2", 2, "table-2", "user-gold-2", "user-bronze-1", 5, 2, "user-gold-2", "completed", -11],
      ["m-lg-7", 2, "Matchday 2", 3, "table-1", "user-silver-2", "user-free-1", 5, 3, "user-silver-2", "completed", -10],
      ["m-lg-8", 2, "Matchday 2", 4, "table-2", "user-bronze-2", "user-free-2", 5, 2, "user-bronze-2", "completed", -10],
      ["m-lg-9", 3, "Matchday 3", 1, "table-3", "user-gold-1", "user-bronze-1", 5, 2, "user-gold-1", "completed", -4],
      ["m-lg-10", 3, "Matchday 3", 2, "table-1", "user-silver-1", "user-gold-2", 5, 4, "user-silver-1", "completed", -3],
      ["m-lg-11", 3, "Matchday 3", 3, "table-2", "user-silver-2", "user-bronze-2", 5, 1, "user-silver-2", "completed", -2],
      ["m-lg-12", 3, "Matchday 3", 4, "table-3", "user-free-1", "user-gold-2", 2, 5, "user-gold-2", "completed", -1],
      ["m-lg-13", 4, "Matchday 4", 1, "table-3", "user-gold-1", "user-silver-2", 0, 0, null, "scheduled", 2],
      ["m-lg-14", 4, "Matchday 4", 2, "table-1", "user-silver-1", "user-bronze-1", 0, 0, null, "scheduled", 2],
    ];
    for (const lm of leagueMatches) {
      insertMatch.run(
        lm[0],
        "comp-premier-league",
        lm[1],
        lm[2],
        lm[3],
        lm[4],
        lm[5],
        lm[6],
        lm[7],
        lm[8],
        lm[9],
        lm[10],
        isoDaysOffset(lm[11]),
        lm[10] === "completed" ? "user-super-admin" : null,
        lm[10] === "completed" ? isoDaysOffset(lm[11]) : null
      );
    }

    // Completed November Classic Finals
    insertMatch.run("m-nov-fin", "comp-nov-classic", 3, "Final", 1, "table-3", "user-gold-1", "user-gold-2", 6, 4, "user-gold-1", "completed", isoDaysOffset(-24), "user-super-admin", isoDaysOffset(-24));

    // 10. Notifications & Audit Logs
    const insertNotif = db.prepare(
      `INSERT INTO notifications (id, user_id, channel, category, subject, body, status, created_at)
       VALUES (?, ?, 'email', ?, ?, ?, 'sent', ?)`
    );
    insertNotif.run("notif-1", "user-gold-1", "membership_activation", "Gold Membership Activated — 250 Game Credits", "Your M-Pesa payment (Receipt SLK9FA8201) of KSh 6,000 was verified. 250 game credits are now active on your Framaks Arena Gold card.", isoDaysOffset(-8));
    insertNotif.run("notif-2", "user-gold-1", "reservation_confirmation", "Table 3 Reserved — Today 6:00 PM", "Your Gold VIP reservation for Table 3 — Gold Match Table is confirmed for today at 6:00 PM.", isoDaysOffset(0));
    insertNotif.run("notif-3", "user-silver-1", "tournament_announcement", "Semi-Final Fixture Scheduled — Framaks Gold Cup", "You are scheduled against Brian Ochieng on Table 3 in the Semi-Finals. Born to break. Built to win!", isoDaysOffset(-1));
    insertNotif.run("notif-4", "user-free-1", "membership_expiry", "Bronze Subscription Expired — Points Preserved", "Your Bronze package has expired. You can continue playing on your Free Member account at KSh 30/game — your 34 Framaks Rewards points never expire!", isoDaysOffset(-15));

    const insertAudit = db.prepare(
      `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAudit.run("aud-1", "user-super-admin", "super_admin", "SYSTEM_INITIALIZED", "branch", mainBranchId, JSON.stringify({ tables: 3, hours: "10:00-23:00" }), isoDaysOffset(-30));
    insertAudit.run("aud-2", "user-super-admin", "super_admin", "MPESA_PAYMENT_VERIFIED", "mpesa_payment", "pay-1", JSON.stringify({ receipt: "SLK9FA8201", package: "gold", amount_ksh: 6000 }), isoDaysOffset(-8));
    insertAudit.run("aud-3", "user-attendant-1", "pool_attendant", "GAME_COMPLETED", "game", "game-1", JSON.stringify({ table: 1, credits_deducted: 2, points_awarded: 2 }), isoDaysOffset(-1));
    insertAudit.run("aud-4", "user-super-admin", "super_admin", "MATCH_RESULT_CONFIRMED", "competition_match", "m-dec-qf4", JSON.stringify({ winner: "user-bronze-1", score: "5-4" }), isoDaysOffset(-1));
  });

  tx();
  ensureDefaultSettingsAndMigrations(db);
  seedMerchIfEmpty(db);
}

export function newId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString("hex")}`;
}

export function getSetting(key: string, fallback = ""): string {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM system_settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row ? row.value : fallback;
}

export function getAllSettings(): Record<string, string> {
  const db = getDb();
  const rows = db
    .prepare("SELECT key, value FROM system_settings")
    .all() as { key: string; value: string }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export function expireOutdatedMemberships() {
  const db = getDb();
  db.prepare(
    `UPDATE memberships
     SET status = 'expired'
     WHERE status = 'active' AND datetime(expires_at) < datetime('now')`
  ).run();
}

export interface ActiveMembershipInfo {
  id: string | null;
  package_id: "gold" | "silver" | "bronze" | "free";
  package_name: string;
  booking_priority: number;
  status: string;
  credits_allocated: number;
  credits_remaining: number;
  starts_at: string | null;
  expires_at: string | null;
}

export function getUserActiveMembership(userId: string): ActiveMembershipInfo {
  expireOutdatedMemberships();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT m.id, m.package_id, p.name as package_name, p.booking_priority,
              m.status, m.credits_allocated, m.credits_remaining, m.starts_at, m.expires_at
       FROM memberships m
       JOIN membership_packages p ON p.id = m.package_id
       WHERE m.user_id = ? AND m.status = 'active'
       ORDER BY p.booking_priority ASC, datetime(m.expires_at) DESC
       LIMIT 1`
    )
    .get(userId) as ActiveMembershipInfo | undefined;

  if (row) return row;

  return {
    id: null,
    package_id: "free",
    package_name: "Free Member",
    booking_priority: 4,
    status: "active",
    credits_allocated: 0,
    credits_remaining: 0,
    starts_at: null,
    expires_at: null,
  };
}

export function getUserLoyaltySummary(userId: string) {
  const db = getDb();
  const totals = db
    .prepare(
      `SELECT
         COALESCE(SUM(points), 0) as balance,
         COALESCE(SUM(CASE WHEN points > 0 THEN points ELSE 0 END), 0) as total_earned,
         COALESCE(SUM(CASE WHEN points < 0 THEN ABS(points) ELSE 0 END), 0) as total_redeemed
       FROM loyalty_transactions
       WHERE user_id = ?`
    )
    .get(userId) as { balance: number; total_earned: number; total_redeemed: number };

  return {
    balance: totals?.balance ?? 0,
    total_earned: totals?.total_earned ?? 0,
    total_redeemed: totals?.total_redeemed ?? 0,
    free_games_available: Math.floor((totals?.balance ?? 0) / 30),
  };
}

export function recordNotification(
  userId: string | null,
  category: string,
  subject: string,
  body: string,
  channel: "email" | "in_app" = "email"
) {
  const db = getDb();
  db.prepare(
    `INSERT INTO notifications (id, user_id, channel, category, subject, body, status)
     VALUES (?, ?, ?, ?, ?, ?, 'sent')`
  ).run(newId("notif"), userId, channel, category, subject, body);
}

export function recordAudit(
  actorUserId: string | null,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown> = {}
) {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId("aud"),
    actorUserId,
    actorRole,
    action,
    entityType,
    entityId,
    JSON.stringify(details)
  );
}
