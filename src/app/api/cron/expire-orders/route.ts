import { timingSafeEqual } from "node:crypto";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { PAYMENT_EXPIRY_MINUTES } from "@/lib/orders";
import { reconcileOrder } from "@/lib/reconcile";

/**
 * Dijalankan otomatis oleh Vercel Cron (lihat vercel.json).
 * Nyisir order PENDING yang udah lewat batas bayar, lalu samakan statusnya
 * dengan Midtrans (EXPIRED / FAILED / ternyata PAID).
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

  console.info("[cron] diproses:", Object.keys(results).length, results);
  return Response.json({ ok: true, processed: results });
}
