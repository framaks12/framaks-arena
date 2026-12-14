# FRAMAKS ARENA — Born to Break. Built to Win.

Full-stack Pool Club Management, Membership, M-Pesa Payments, Framaks Rewards Loyalty, Reservations, Tournaments, Leagues & Player Rankings Platform.

## Highlights & Confirmed Club Rules
- **Tables & Hours**: 3 Championship 9ft Slate Tables (`Table 1`, `Table 2`, `Table 3`), operating **10:00 AM – 11:00 PM** daily (configurable in Super Admin Settings).
- **Memberships (Monthly via Safaricom M-Pesa STK Push)**:
  - **Free Member** — KSh 0 (Pay KSh 30/game, digital QR card, loyalty points, free competitions)
  - **Bronze** — KSh 3,000/month — 120 game credits (Priority 3)
  - **Silver** — KSh 4,500/month — 180 game credits (Priority 2 + priority tournament entry)
  - **Gold** — KSh 6,000/month — 250 game credits (VIP Priority 1 + early tournament seeding)
  - Unused monthly credits expire at cycle end; credits are non-transferable; expired paid members continue on Free tier at KSh 30/game.
  - Auto-activates immediately on verified M-Pesa callback (with optional manual Super Admin approval toggle in Admin Settings).
- **Framaks Rewards ("Play. Earn. Redeem.")**:
  - 1 point per verified completed game for every registered player (whether paid or subscription credit).
  - 30 points = 1 Free Game (KSh 30 value).
  - Points **never expire** and are non-transferable.
- **Competitions & Verified Rankings**:
  - All tournaments & leagues are **free to enter**.
  - Supports Single Elimination, Double Elimination, Round Robin, Weekly Tournaments, Monthly Championships, and Pool Leagues with automatic fixture generation and bracket advancement.
  - Official rankings (Overall, Monthly, Weekly, Player of the Month, Top 3) are computed exclusively from **verified competition results**.

## Demo Accounts (Seeded Automatically)
| Role | Email | Password | Highlights |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@framaks.online` | `Admin@2026!` | Financials, M-Pesa refunds, settings, branches, staff, audit logs |
| **Pool Attendant** | `attendant@framaks.online` | `Staff@2026!` | 3-table live board, QR check-in, game recording & credit settlement |
| **Gold Member (#1)** | `brian@framaks.online` | `Member@2026!` | 194 credits, 38 loyalty pts, QR card, #1 overall ranking |
| **Free Member** | `collins@framaks.online` | `Member@2026!` | 34 lifetime points ready for 30-pt free game redemption |

## Running Locally
```bash
npm install
npm run dev
```

## Production Setup (Safaricom Daraja + Supabase PostgreSQL)
1. Copy `.env.example` to `.env.local`.
2. Add your Safaricom Daraja credentials (`MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_PASSKEY`, `MPESA_SHORTCODE`, `MPESA_CALLBACK_URL`) and set `MPESA_MODE="production"` (or `"daraja_sandbox"`). All Daraja credentials stay strictly server-side.
3. For Supabase PostgreSQL deployment, run `supabase/schema.sql` in the Supabase SQL Editor and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
