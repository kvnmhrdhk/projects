import "server-only";
import { getAdminSupabase } from "./supabase/admin";
import { getTransactionStatus } from "./midtrans";
import { onOrderPaid } from "./on-order-paid";
import { mapMidtransStatus } from "./payment-status";
import { PAYMENT_EXPIRY_MINUTES, type OrderStatus } from "./orders";

/** Jeda tambahan sebelum order tanpa transaksi dianggap kedaluwarsa. */
const EXPIRY_GRACE_MINUTES = 5;

/**
 * Samakan status order di database dengan status asli di Midtrans.
 * Dipakai webhook DAN halaman order (jaga-jaga kalau webhook telat/gagal).
 *
 * Aman dipanggil berkali-kali: update hanya terjadi dari PENDING,
 * dan onOrderPaid cuma jalan sekali.
 */
export async function reconcileOrder(
  orderCode: string,
): Promise<{ status: OrderStatus | null; changed: boolean }> {
  const db = getAdminSupabase();

  const { data: order, error } = await db
    .from("orders")
    .select("order_code, amount, status, created_at")
    .eq("order_code", orderCode)
    .maybeSingle();
  if (error) throw error;
  if (!order) return { status: null, changed: false };
  if (order.status !== "PENDING") return { status: order.status, changed: false };

  const live = await getTransactionStatus(orderCode);

  let next: OrderStatus | null;

  if (live.status_code === "404" || !live.transaction_status) {
    // "404" = pembeli belum pernah pilih metode bayar → transaksinya belum ada di Midtrans,
    // jadi Midtrans gak akan pernah kirim notifikasi. Kita yang tutup sendiri setelah lewat batas waktu.
    const ageMs = Date.now() - new Date(order.created_at).getTime();
    const limitMs = (PAYMENT_EXPIRY_MINUTES + EXPIRY_GRACE_MINUTES) * 60_000;
    if (ageMs < limitMs) return { status: "PENDING", changed: false };
    next = "EXPIRED";
  } else {
    next = mapMidtransStatus(live.transaction_status, live.fraud_status);
    if (!next) return { status: "PENDING", changed: false };
  }

  if (next === "PAID") {
    const paidAmount = Math.round(Number(live.gross_amount));
    if (paidAmount !== order.amount) {
      console.error("[reconcile] NOMINAL TIDAK COCOK", orderCode, {
        db: order.amount,
        midtrans: paidAmount,
      });
      return { status: "PENDING", changed: false };
    }
  }

  // Update atomik: cuma berhasil kalau status masih PENDING.
  const { data: updated, error: updateError } = await db
    .from("orders")
    .update({
      status: next,
      payment_type: live.payment_type ?? null,
      midtrans_transaction_id: live.transaction_id ?? null,
      paid_at: next === "PAID" ? new Date().toISOString() : null,
    })
    .eq("order_code", orderCode)
    .eq("status", "PENDING")
    .select("order_code")
    .maybeSingle();
  if (updateError) throw updateError;

  if (updated && next === "PAID") await onOrderPaid(orderCode);

  console.info("[reconcile]", orderCode, "→", updated ? next : "(sudah diproses)");
  return { status: next, changed: Boolean(updated) };
}
