import { ORDER_CODE_PATTERN } from "@/lib/orders";
import { isValidSignature } from "@/lib/payment-status";
import { reconcileOrder } from "@/lib/reconcile";

/**
 * Webhook Midtrans ("Payment Notification URL").
 *
 * Prinsip keamanan:
 * - Isi notifikasi TIDAK dipercaya. Notifikasi cuma jadi "colekan":
 *   status asli selalu ditanya ulang ke API Midtrans pakai server key kita
 *   (lihat reconcileOrder).
 * - Update status hanya dari PENDING dan atomik, jadi notifikasi dobel
 *   gak bikin email/log dobel.
 *
 * Balasan 200 = "udah diterima". Balasan 5xx = Midtrans akan kirim ulang.
 */
export async function POST(request: Request) {
  const n = (await request.json().catch(() => null)) as Record<string, string> | null;
  const orderCode = n?.order_id;

  // Notifikasi tes dari dashboard / order bukan milik toko ini → terima & abaikan.
  if (!orderCode || !ORDER_CODE_PATTERN.test(orderCode)) {
    console.warn("[webhook] diabaikan, order_id tidak dikenal:", orderCode);
    return Response.json({ ok: true, ignored: true });
  }

  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    console.error("[webhook] MIDTRANS_SERVER_KEY belum diisi");
    return Response.json({ ok: false }, { status: 500 });
  }

  if (!isValidSignature(n, serverKey)) {
    // Dicatat, tapi tetap aman: keputusan status diambil dari API Midtrans, bukan dari notifikasi ini.
    console.warn("[webhook] signature tidak cocok untuk", orderCode, "→ tetap cek ulang ke API");
  }

  try {
    const result = await reconcileOrder(orderCode);
    if (result.status === null) {
      console.warn("[webhook] order tidak ada di database:", orderCode);
      return Response.json({ ok: true, ignored: true });
    }
    return Response.json({ ok: true, status: result.status });
  } catch (err) {
    const e = err as { message?: string; code?: string; status?: number };
    console.error("[webhook] gagal:", e?.status ?? e?.code ?? "", e?.message ?? err);
    return Response.json({ ok: false }, { status: 500 }); // Midtrans akan kirim ulang
  }
}
