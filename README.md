# Toko (testing)

Web commerce produk digital untuk belajar integrasi:
Vercel (hosting) · Supabase (database & file) · Midtrans (pembayaran) · Resend (email) · Google Sheets (kelola konten).

## Aturan keamanan

- Semua key rahasia hanya diisi di **Vercel → Settings → Environment Variables**, tidak pernah di-commit ke repo ini dan tidak pernah ditempel di chat.
- Daftar nama variabel ada di `.env.example`.
- Variabel tanpa awalan `NEXT_PUBLIC_` hanya boleh dipakai di server.

## Progres

- [x] Fase 1: Web online di Vercel
- [x] Fase 2: Database produk (Supabase)
- [ ] Fase 3: Checkout (Midtrans Sandbox)
- [ ] Fase 4: Webhook pembayaran
- [ ] Fase 5: Download produk digital
- [ ] Fase 6: Email konfirmasi (Resend)
- [ ] Fase 7: Kelola konten via Google Sheets
- [ ] Fase 8: Pengaman tambahan
- [ ] Fase 9: Uji semua skenario
