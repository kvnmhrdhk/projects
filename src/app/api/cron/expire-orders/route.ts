import { timingSafeEqual } from "node:crypto";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { PAYMENT_EXPIRY_MINUTES } from "@/lib/orders";
import { reconcileOrder } from "@/lib/reconcile";
import { sendPaidEmail } from "@/lib/on-order-paid";
import { logPaidOrderToSheet } from "@/lib/sheets";

/**
 * Dijalankan otomatis oleh Vercel Cron (lihat vercel.json).
 * 1) Nyisir order PENDING yang udah lewat batas bayar, lalu samakan statusnya
 *    dengan Midtrans (EXPIRED / FAILED / ternyata PAID).
 * 2) Kirim ulang email lunas yang sempat gagal terkirim.
 * 3) Catat ulang ke Google Sheet order lunas yang sempat gagal dicatat.
 *
 * Diamankan pakai CRON_SECRET: Vercel otomatis mengirim
 * header "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const authorized =
    Boolean(secret) &&
    auth.length === expected.length &&
    timingSafeEqual(Buffer.from(auth), Buffer.from(expected));
  if (!authorized) return new Response("Unauthorized", { status: 401 });

  const cutoff = new Date(Date.now() - (PAYMENT_EXPIRY_MINUTES + 5) * 60_000).toISOString();
  const { data, error } = await getAdminSupabase()
    .from("orders")
    .select("order_code")
    .eq("status", "PENDING")
    .lt("created_at", cutoff)
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) {
    console.error("[cron] gagal ambil order:", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }

  const results: Record<string, string> = {};
  for (const { order_code } of data ?? []) {
    try {
      const r = await reconcileOrder(order_code);
      results[order_code] = r.status ?? "missing";
    } catch (err) {
      const e = err as { message?: string };
      results[order_code] = `error: ${e?.message ?? "unknown"}`;
    }
  }

  // Kirim ulang email yang sempat gagal (order lunas 3 hari terakhir).
  const since = new Date(Date.now() - 3 * 24 * 60 * 60_000).toISOString();
  const { data: unsent } = await getAdminSupabase()
    .from("orders")
    .select("order_code")
    .eq("status", "PAID")
    .is("email_sent_at", null)
    .gt("paid_at", since)
    .limit(20);
  const emails: Record<string, string> = {};
  for (const { order_code } of unsent ?? []) {
    try {
      const r = await sendPaidEmail(order_code);
      emails[order_code] = r.sent ? "sent" : r.reason;
    } catch (err) {
      emails[order_code] = `error: ${err instanceof Error ? err.message : "unknown"}`;
    }
  }

  // Catat ulang ke Sheet order lunas yang sempat gagal dicatat.
  const { data: unlogged } = await getAdminSupabase()
    .from("orders")
    .select("order_code")
    .eq("status", "PAID")
    .is("sheet_logged_at", null)
    .gt("paid_at", since)
    .limit(20);
  const sheet: Record<string, string> = {};
  for (const { order_code } of unlogged ?? []) {
    try {
      const r = await logPaidOrderToSheet(order_code);
      sheet[order_code] = r.logged ? "logged" : r.reason;
    } catch (err) {
      sheet[order_code] = `error: ${err instanceof Error ? err.message : "unknown"}`;
    }
  }

  console.info("[cron] diproses:", Object.keys(results).length, results, "email ulang:", emails, "sheet ulang:", sheet);
  return Response.json({ ok: true, processed: results, emails, sheet });
}
