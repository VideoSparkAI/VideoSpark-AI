-- VideoSpark AI Affiliate Tracking schema
-- Run once in Supabase SQL Editor after creating the project.
-- Keep all writes server-side with the Supabase service-role key in Vercel env vars.
-- Never expose the service-role key in browser code.

create extension if not exists pgcrypto;

create table if not exists public.affiliate_applications (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  country text not null default 'India',
  promotion_platform text,
  audience_size text,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.affiliates (
  id uuid primary key default gen_random_uuid(),
  application_id uuid unique references public.affiliate_applications(id),
  name text not null,
  email text not null unique,
  referral_code text not null unique,
  commission_rate_bps integer not null default 0
    check (commission_rate_bps between 0 and 10000),
  status text not null default 'pending'
    check (status in ('pending','active','paused','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.affiliate_clicks (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliates(id),
  referral_code text not null,
  anonymous_visitor_id text,
  landing_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.affiliate_referrals (
  id uuid primary key default gen_random_uuid(),
  affiliate_id uuid not null references public.affiliates(id),
  referral_code text not null,
  customer_ref text not null,
  first_click_id uuid references public.affiliate_clicks(id),
  attributed_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  status text not null default 'attributed'
    check (status in ('attributed','converted','expired','rejected')),
  unique (customer_ref)
);

create table if not exists public.affiliate_orders (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid references public.affiliate_referrals(id),
  affiliate_id uuid references public.affiliates(id),
  payment_provider text not null default 'razorpay',
  provider_order_id text not null unique,
  provider_payment_id text unique,
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR',
  payment_status text not null default 'created'
    check (payment_status in ('created','paid','failed','refunded','partially_refunded')),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.affiliate_commissions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.affiliate_orders(id),
  affiliate_id uuid not null references public.affiliates(id),
  commission_rate_bps integer not null check (commission_rate_bps between 0 and 10000),
  commission_amount_paise bigint not null check (commission_amount_paise >= 0),
  status text not null default 'pending'
    check (status in ('pending','approved','paid','rejected','reversed')),
  approved_at timestamptz,
  paid_at timestamptz,
  payout_reference text,
  created_at timestamptz not null default now()
);

create index if not exists affiliate_clicks_affiliate_created_idx
  on public.affiliate_clicks (affiliate_id, created_at desc);
create index if not exists affiliate_referrals_affiliate_idx
  on public.affiliate_referrals (affiliate_id, attributed_at desc);
create index if not exists affiliate_orders_affiliate_status_idx
  on public.affiliate_orders (affiliate_id, payment_status);
create index if not exists affiliate_commissions_affiliate_status_idx
  on public.affiliate_commissions (affiliate_id, status);

-- No anon/authenticated policies are intentionally created.
-- Browser clients cannot read or write affiliate, order, or commission records.
-- Trusted Vercel API routes must validate input and use the server-only service-role key.
alter table public.affiliate_applications enable row level security;
alter table public.affiliates enable row level security;
alter table public.affiliate_clicks enable row level security;
alter table public.affiliate_referrals enable row level security;
alter table public.affiliate_orders enable row level security;
alter table public.affiliate_commissions enable row level security;
