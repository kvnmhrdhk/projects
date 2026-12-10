import { connection } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { ORDER_CODE_PATTERN } from "@/lib/orders";

/** Nama bucket private di Supabase Storage. */
const BUCKET = "produk-digital";
/** Link download asli cuma hidup 60 detik. Tiap klik dibuatkan link baru. */
const SIGNED_URL_TTL_SECONDS = 60;

/**
 * GET /api/download/TK-...
 * Cek order LUNAS → buat signed URL sesaat → redirect ke file.
 * File asli gak pernah punya link publik permanen.
 */
export async function GET(
  request: Request,
  ctx: RouteContext<"/api/download/[code]">,
) {
  await connection();
  const { code } = await ctx.params;
  const back = (reason: string) =>
    Response.redirect(new URL(`/order/${encodeURIComponent(code)}?download=${reason}`, request.url), 303);

  if (!ORDER_CODE_PATTERN.test(code)) {
    return Response.redirect(new URL("/", request.url), 303);
  }

  try {
    const db = getAdminSupabase();
    const { data: order, error } = await db
      .from("orders")
      .select("status, products(file_path, slug)")
      .eq("order_code", code)
      .maybeSingle();
    if (error) throw error;
    if (!order) return Response.redirect(new URL("/", request.url), 303);
    if (order.status !== "PAID") return back("unpaid");

    const product = order.products as unknown as { file_path: string | null; slug: string } | null;
    if (!product?.file_path) return back("nofile");

    const ext = product.file_path.includes(".") ? product.file_path.split(".").pop() : "";
    const { data: signed, error: signError } = await db.storage
      .from(BUCKET)
      .createSignedUrl(product.file_path, SIGNED_URL_TTL_SECONDS, {
        download: ext ? `${product.slug}.${ext}` : product.slug,
      });
    if (signError || !signed) {
      console.error("[download] gagal bikin signed URL:", code, signError?.message);
      return back("error");
    }

    console.info("[download]", code);
    return new Response(null, {
      status: 303,
      headers: { Location: signed.signedUrl, "Cache-Control": "no-store" },
    });
  } catch (err) {
    const e = err as { message?: string };
    console.error("[download] error:", code, e?.message ?? err);
    return back("error");
  }
}
