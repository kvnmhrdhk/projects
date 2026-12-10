-- =========================================================
-- Fase 7: kolom tambahan untuk Google Sheets
-- Jalankan sekali di Supabase → SQL Editor
-- =========================================================

-- Gambar produk (URL https). Kosong = pakai placeholder.
alter table public.products add column if not exists image_url text;

-- Penanda order sudah dicatat ke Sheet (biar gak dobel & bisa dicoba ulang).
alter table public.orders add column if not exists sheet_logged_at timestamptz;
