-- VideoSpark AI marketplace intake and commission policy
-- Platform fee is fixed at 10% of the verified gross sale amount.
-- Seller-requested affiliate commission is capped at 90% so the combined
-- platform fee + affiliate commission can never exceed 100%.
-- Submissions remain pending; this schema does not enable checkout or payouts.

create table if not exists public.marketplace_submissions (
  id uuid primary key default gen_random_uuid(),
  seller_name text not null,
  seller_email text not null,
  product_title text not null,
  category text not null,
  description text not null,
  product_url text,
  price_paise bigint not null check (price_paise > 0),
  requested_affiliate_commission_bps integer not null
    check (requested_affiliate_commission_bps between 0 and 9000),
  platform_fee_bps integer not null default 1000
    check (platform_fee_bps = 1000),
  seller_share_bps integer generated always as
    (10000 - platform_fee_bps - requested_affiliate_commission_bps) stored,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','paused')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists marketplace_submissions_status_created_idx
  on public.marketplace_submissions (status, created_at desc);

alter table public.marketplace_submissions enable row level security;
-- No anon/authenticated policies: all writes and reads stay server-side.

 
-- Private seller verification photos. Only service_role accesses this bucket.
alter table public.marketplace_submissions
  add column if not exists verification_document_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marketplace-verification', 'marketplace-verification', false, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
