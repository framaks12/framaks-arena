-- =============================================================================
-- FRAMAKS ARENA — Supabase PostgreSQL Production Schema
-- Multi-branch Pool Club Management, Membership, Loyalty & Competition Platform
-- Run this script in the Supabase SQL Editor when deploying to PostgreSQL.
-- =============================================================================

create extension if not exists "pgcrypto";

create table if not exists branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  address text not null,
  city text not null default 'Nairobi',
  phone text not null,
  email text not null,
  opening_time text not null default '10:00',
  closing_time text not null default '23:00',
  status text not null default 'active' check (status in ('active', 'coming_soon', 'inactive')),
  created_at timestamptz not null default now()
);

create table if not exists system_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

create table if not exists membership_packages (
  id text primary key,
  name text not null,
  price_ksh integer not null default 0,
  monthly_credits integer not null default 0,
  booking_priority integer not null,
  tournament_priority text not null,
  badge_color text not null default '#C9A227',
  features_json jsonb not null default '[]'::jsonb,
  is_active boolean not null default true
);

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  member_code text unique not null,
  qr_token text unique not null,
  full_name text not null,
  nickname text,
  email text unique not null,
  phone text not null,
  role text not null default 'member' check (role in ('member', 'pool_attendant', 'super_admin', 'tournament_manager', 'accountant', 'branch_manager')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  branch_id uuid references branches(id),
  bio text,
  created_at timestamptz not null default now()
);

create table if not exists memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  package_id text not null references membership_packages(id),
  status text not null default 'active' check (status in ('active', 'pending_approval', 'expired', 'suspended', 'rejected')),
  credits_allocated integer not null default 0,
  credits_remaining integer not null default 0,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  approved_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists mpesa_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  membership_id uuid references memberships(id),
  package_id text references membership_packages(id),
  branch_id uuid references branches(id),
  phone_number text not null,
  amount_ksh integer not null,
  checkout_request_id text unique not null,
  merchant_request_id text,
  mpesa_receipt_number text unique,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed', 'cancelled', 'refunded')),
  payment_method text not null default 'mpesa' check (payment_method in ('mpesa', 'cash')),
  payment_type text not null default 'subscription' check (payment_type in ('subscription', 'walk_in_game', 'other')),
  environment text not null default 'sandbox',
  result_desc text,
  raw_callback_json jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists pool_tables (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  table_number integer not null,
  name text not null,
  table_type text not null default '9ft Tournament Slate',
  status text not null default 'available' check (status in ('available', 'occupied', 'reserved', 'maintenance')),
  unique (branch_id, table_number)
);

create table if not exists reservations (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  table_id uuid not null references pool_tables(id),
  user_id uuid references profiles(id),
  guest_name text not null,
  guest_phone text not null,
  guest_email text,
  booking_date date not null,
  start_time text not null,
  end_time text not null,
  priority_tier text not null default 'non_member',
  priority_rank integer not null default 5,
  status text not null default 'confirmed' check (status in ('confirmed', 'checked_in', 'completed', 'cancelled', 'no_show')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  table_id uuid not null references pool_tables(id),
  reservation_id uuid references reservations(id),
  idempotency_key text unique not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'void')),
  player1_type text not null check (player1_type in ('paid_member', 'free_member', 'walk_in')),
  player1_user_id uuid references profiles(id),
  player1_name text not null,
  player1_credits_deducted integer not null default 0,
  player1_cash_ksh integer not null default 0,
  player1_points_awarded integer not null default 0,
  player2_type text not null check (player2_type in ('paid_member', 'free_member', 'walk_in')),
  player2_user_id uuid references profiles(id),
  player2_name text not null,
  player2_credits_deducted integer not null default 0,
  player2_cash_ksh integer not null default 0,
  player2_points_awarded integer not null default 0,
  winner_side text check (winner_side in ('player1', 'player2')),
  payment_method text not null default 'credits',
  recorded_by uuid references profiles(id),
  started_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists loyalty_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  game_id uuid references games(id),
  type text not null check (type in ('earned', 'redeemed', 'admin_adjustment')),
  points integer not null,
  balance_after integer not null,
  description text not null,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists competitions (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references branches(id),
  name text not null,
  slug text unique not null,
  type text not null check (type in ('tournament', 'league')),
  format text not null check (format in ('single_elimination', 'double_elimination', 'round_robin', 'weekly_tournament', 'monthly_championship', 'pool_league')),
  entry_fee_ksh integer not null default 0,
  status text not null default 'registration_open' check (status in ('upcoming', 'registration_open', 'in_progress', 'completed')),
  start_date date not null,
  end_date date,
  max_players integer not null default 16,
  prize_description text not null,
  description text not null,
  champion_user_id uuid references profiles(id),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists competition_registrations (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  seed integer,
  priority_tier text not null default 'free',
  status text not null default 'registered' check (status in ('registered', 'checked_in', 'eliminated', 'champion')),
  registered_at timestamptz not null default now(),
  unique (competition_id, user_id)
);

create table if not exists competition_matches (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions(id) on delete cascade,
  round_number integer not null default 1,
  round_name text not null,
  match_order integer not null default 1,
  table_id uuid references pool_tables(id),
  player1_id uuid references profiles(id),
  player2_id uuid references profiles(id),
  player1_score integer not null default 0,
  player2_score integer not null default 0,
  winner_id uuid references profiles(id),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'bye')),
  scheduled_at timestamptz,
  confirmed_by uuid references profiles(id),
  confirmed_at timestamptz
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  channel text not null default 'email',
  category text not null,
  subject text not null,
  body text not null,
  status text not null default 'sent',
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references profiles(id),
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists merch_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  user_id uuid references profiles(id),
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  item_name text not null default 'Framaks Arena Official Pro Jersey',
  size text not null check (size in ('S', 'M', 'L', 'XL', 'XXL')),
  custom_back_name text,
  quantity integer not null default 1,
  unit_price_ksh integer not null default 2500,
  total_ksh integer not null,
  payment_method text not null default 'mpesa' check (payment_method in ('mpesa', 'pay_at_arena')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed')),
  mpesa_checkout_id text unique,
  mpesa_receipt_number text unique,
  fulfillment_status text not null default 'pending' check (fulfillment_status in ('pending', 'printing', 'ready_for_pickup', 'delivered')),
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (configure service-role API access & member-scoped read policies)
alter table profiles enable row level security;
alter table memberships enable row level security;
alter table mpesa_payments enable row level security;
alter table loyalty_transactions enable row level security;
alter table audit_logs enable row level security;
alter table merch_orders enable row level security;
