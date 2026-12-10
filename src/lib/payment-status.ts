import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { OrderStatus } from "./orders";

/**
 * Cek tanda tangan notifikasi Midtrans:
 * SHA512(order_id + status_code + gross_amount + ServerKey)
 */
export function isValidSignature(
  n: { order_id?: string; status_code?: string; gross_amount?: string; signature_key?: string },
  serverKey: string,
) {
  if (!n.order_id || !n.status_code || !n.gross_amount || !n.signature_key) return false;
  const expected = createHash("sha512")
    .update(n.order_id + n.status_code + n.gross_amount + serverKey)
    .digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(n.signature_key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Terjemahkan status Midtrans → status order kita.
 * null = gak perlu ubah apa-apa (misal masih pending).
 */
export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string,
): OrderStatus | null {
  switch (transactionStatus) {
    case "settlement":
      return "PAID";
    case "capture": // kartu kredit
      return fraudStatus === "accept" || !fraudStatus ? "PAID" : null;
    case "expire":
      return "EXPIRED";
    case "deny":
    case "cancel":
    case "failure":
      return "FAILED";
    default:
      return null; // pending, authorize, refund, dll. Refund ditangani nanti.
  }
}
