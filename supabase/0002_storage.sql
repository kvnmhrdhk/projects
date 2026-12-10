-- =========================================================
-- Fase 5: tempat file produk digital (PRIVATE)
-- Jalankan sekali di Supabase → SQL Editor
-- =========================================================

-- 1) Bucket private: file gak bisa diakses tanpa link bertanda tangan dari server.
insert into storage.buckets (id, name, public)
values ('produk-digital', 'produk-digital', false)
on conflict (id) do update set public = false;

-- 2) Hubungkan produk dummy ke nama file di bucket.
update public.products set file_path = 'template-cv-ats.pdf'    where slug = 'template-cv-ats';
update public.products set file_path = 'ebook-ui-ux-pemula.pdf' where slug = 'ebook-ui-ux-pemula';
