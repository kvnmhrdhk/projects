import "server-only";
import { getAdminSupabase } from "./supabase/admin";
import { buildPaidEmail, sendEmail } from "./email";
import { logPaidOrderToSheet } from "./sheets";

/**
 * Dipanggil saat order baru berubah jadi PAID.
 * Aksi setelah bayar:
 *   - kirim email konfirmasi (Resend)
 *   - catat ke tab "Order" di Google Sheets
 * Error di sini TIDAK membatalkan status PAID, jadi semuanya ditangkap.
 */
export async function onOrderPaid(orderCode: string) {
  const msg = (err: unknown) => (err instanceof Error ? err.message : (err as { message?: string })?.message ?? err);
  await Promise.all([
    sendPaidEmail(orderCode).catch((err) =>
      console.error("[onOrderPaid] email gagal:", orderCode, msg(err)),
    ),
    logPaidOrderToSheet(orderCode).catch((err) =>
      console.error("[onOrderPaid] catat Sheet gagal:", orderCode, msg(err)),
    ),
  ]);
}

/**
 * Kirim email lunas, maksimal sekali per order.
 * Caranya: "klaim" dulu kolom email_sent_at (cuma berhasil kalau masih kosong),
 * baru kirim. Kalau kirimnya gagal, klaim dilepas lagi biar bisa dicoba ulang.
 */
export async function sendPaidEmail(orderCode: string) {
  const db = getAdminSupabase();
  const now = new Date().toISOString();

  const { data: order, error } = await db
    .from("orders")
    .update({ email_sent_at: now })
    .eq("order_code", orderCode)
    .eq("status", "PAID")
    .is("email_sent_at", null)
    .select("order_code, product_name, amount, buyer_name, buyer_email, paid_at")
    .maybeSingle();
  if (error) throw error;
  if (!order) return { sent: false, reason: "already_sent_or_not_paid" as const };

  try {
    const email = buildPaidEmail({
      orderCode: order.order_code,
      productName: order.product_name,
      amount: order.amount,
      buyerName: order.buyer_name,
      buyerEmail: order.buyer_email,
      paidAt: order.paid_at ?? now,
    });
    const { id } = await sendEmail({
      to: order.buyer_email,
      ...email,
      idempotencyKey: `paid-${order.order_code}`,
    });
    console.info("[email] terkirim:", orderCode, id);
    return { sent: true as const };
  } catch (err) {
    await db.from("orders").update({ email_sent_at: null }).eq("order_code", orderCode);
    throw err;
  }
}
