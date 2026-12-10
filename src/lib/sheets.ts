import "server-only";
import { timingSafeEqual } from "node:crypto";
import { getAdminSupabase } from "./supabase/admin";

/** Bandingkan "Authorization: Bearer <secret>" dengan aman (anti timing attack). */
export function isAuthorizedBySheetsSecret(header: string | null) {
  const secret = process.env.SHEETS_SECRET;
  if (!secret || secret.length < 32 || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(header);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/**
 * Catat order lunas ke tab "Order" di Google Sheet (lewat Apps Script Web App).
 * Maksimal sekali per order: klaim kolom sheet_logged_at dulu, lepas lagi kalau gagal.
 */
export async function logPaidOrderToSheet(orderCode: string) {
  const url = process.env.SHEETS_WEBHOOK_URL;
  const secret = process.env.SHEETS_SECRET;
  if (!url || !secret) {
    return { logged: false, reason: "not_configured" as const };
  }

  const db = getAdminSupabase();
  const now = new Date().toISOString();
  const { data: order, error } = await db
    .from("orders")
    .update({ sheet_logged_at: now })
    .eq("order_code", orderCode)
    .eq("status", "PAID")
    .is("sheet_logged_at", null)
    .select("order_code, product_name, amount, buyer_name, buyer_email, payment_type, paid_at")
    .maybeSingle();
  if (error) throw error;
  if (!order) return { logged: false, reason: "already_logged_or_not_paid" as const };

  try {
    // Apps Script gak bisa baca header, jadi secret dikirim di body (lewat HTTPS).
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, type: "order_paid", order }),
      redirect: "follow",
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!res.ok || !body?.ok) {
      throw new Error(`Sheet menolak: HTTP ${res.status} ${body?.error ?? ""}`.trim());
    }
    console.info("[sheets] order dicatat:", orderCode);
    return { logged: true as const };
  } catch (err) {
    await db.from("orders").update({ sheet_logged_at: null }).eq("order_code", orderCode);
    throw err;
  }
}
