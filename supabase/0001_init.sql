-- =========================================================
-- Fase 2: tabel produk & order + keamanan (RLS)
-- Jalankan sekali di Supabase → SQL Editor → New query → Run
-- =========================================================

-- 1) Tabel produk
create table if not exists public.products (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique,              -- dipakai di URL: /produk/[slug]
  name        text not null,
  description text,
  price       integer not null check (price > 0), -- dalam rupiah, tanpa desimal
  file_path   text,                              -- lokasi file di Storage (Fase 5)
  is_active   boolean not null default true,     -- false = disembunyikan dari web
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 2) Tabel order
create table if not exists public.orders (
  id                      uuid primary key default gen_random_uuid(),
  order_code              text not null unique,  -- dikirim ke Midtrans sebagai order_id
  product_id              uuid not null references public.products(id),
  product_name            text not null,         -- disalin saat order dibuat
  amount                  integer not null check (amount > 0),
  buyer_name              text not null,
  buyer_email             text not null,
  status                  text not null default 'PENDING'
                          check (status in ('PENDING','PAID','EXPIRED','FAILED')),
  payment_type            text,                  -- qris, bank_transfer, dst
  midtrans_transaction_id text,
  paid_at                 timestamptz,
  email_sent_at           timestamptz,           -- penanda biar email gak terkirim dobel
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index if not exists orders_status_idx on public.orders (status);
create index if not exists orders_email_idx  on public.orders (lower(buyer_email));

-- 3) updated_at otomatis
create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- 4) KEAMANAN: nyalakan Row Level Security
alter table public.products enable row level security;
alter table public.orders   enable row level security;

-- Publik cuma boleh MEMBACA produk yang aktif. Tidak bisa tambah/ubah/hapus.
drop policy if exists "Publik baca produk aktif" on public.products;
create policy "Publik baca produk aktif" on public.products
  for select to anon, authenticated
  using (is_active = true);

-- Izin dasar: role publik boleh SELECT produk (tetap disaring RLS di atas).
grant usage on schema public to anon, authenticated;
grant select on public.products to anon, authenticated;

-- Server (secret key / service_role) boleh kelola produk & order.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.products to service_role;
grant select, insert, update, delete on public.orders   to service_role;

-- orders: SENGAJA tanpa policy publik.
-- Artinya hanya server (pakai secret key) yang bisa baca/tulis order.

-- 5) Produk dummy buat testing
insert into public.products (slug, name, description, price, sort_order) values
  ('template-cv-ats', 'Template CV ATS-Friendly',
   'Template CV yang lolos sistem rekrutmen otomatis. Format Google Docs & Word.', 25000, 1),
  ('ebook-ui-ux-pemula', 'E-book UI/UX untuk Pemula',
   'Panduan 80 halaman dari riset sampai prototipe, lengkap dengan studi kasus.', 49000, 2)
on conflict (slug) do nothing;
