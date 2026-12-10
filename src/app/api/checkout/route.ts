import { z } from "zod";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { MissingEnvError } from "@/lib/supabase/public";
import { createSnapTransaction, MidtransError } from "@/lib/midtrans";
import { generateOrderCode, PAYMENT_EXPIRY_MINUTES } from "@/lib/orders";

const Body = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,80}$/),
  name: z.string().trim().min(2).max(80),
  email: z.email().max(254),
});

export type CheckoutResponse =
  | { ok: true; token: string; orderCode: string }
  | {
      ok: false;
      code: "invalid_input" | "product_unavailable" | "config" | "payment_gateway" | "server";
      message: string;
      fields?: Partial<Record<"name" | "email", string>>;
    };

function reply(body: CheckoutResponse, status: number) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  // 1) Tolak request dari situs lain (proteksi dasar dari form palsu di web orang).
  const origin = request.headers.get("origin");
  const self = new URL(request.url).origin;
  if (origin && origin !== self) {
    return reply({ ok: false, code: "server", message: "Request ditolak." }, 403);
  }

  // 2) Validasi input. Harga TIDAK diterima dari browser.
  const json = await request.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    const fields: Partial<Record<"name" | "email", string>> = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "name") fields.name = "Nama minimal 2 huruf.";
      if (issue.path[0] === "email") fields.email = "Format emailnya belum benar.";
    }
    return reply(
      { ok: false, code: "invalid_input", message: "Cek lagi isian kamu.", fields },
      400,
    );
  }
  const { slug, name, email } = parsed.data;

  try {
    const db = getAdminSupabase();

    // 3) Ambil produk + harga dari database.
    const { data: product, error: productError } = await db
      .from("products")
      .select("id, name, price")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (productError) throw productError;
    if (!product) {
      return reply(
        {
          ok: false,
          code: "product_unavailable",
          message: "Produk ini udah gak dijual. Coba muat ulang halaman.",
        },
        404,
      );
    }

    // 4) Simpan order PENDING dulu, baru minta token ke Midtrans.
    const orderCode = generateOrderCode();
    const { error: insertError } = await db.from("orders").insert({
      order_code: orderCode,
      product_id: product.id,
      product_name: product.name,
      amount: product.price,
      buyer_name: name,
      buyer_email: email.toLowerCase(),
      status: "PENDING",
    });
    if (insertError) throw insertError;

    // 5) Minta Snap token.
    try {
      const { token } = await createSnapTransaction({
        orderCode,
        amount: product.price,
        item: { id: product.id, name: product.name, price: product.price },
        customer: { name, email },
        finishUrl: `${self}/order/${orderCode}`,
        expiryMinutes: PAYMENT_EXPIRY_MINUTES,
      });
      return reply({ ok: true, token, orderCode }, 200);
    } catch (err) {
      // Token gagal dibuat → order ini gak akan pernah dibayar, tandai FAILED.
      await db.from("orders").update({ status: "FAILED" }).eq("order_code", orderCode);
      throw err;
    }
  } catch (err) {
    if (err instanceof MissingEnvError) {
      console.error("[checkout] config:", err.message);
      return reply(
        { ok: false, code: "config", message: "Pembayaran belum disetel. Hubungi pengelola toko." },
        500,
      );
    }
    if (err instanceof MidtransError) {
      console.error("[checkout] midtrans:", err.status, err.message);
      return reply(
        {
          ok: false,
          code: err.status === 401 ? "config" : "payment_gateway",
          message:
            err.status === 401
              ? "Pembayaran belum disetel. Hubungi pengelola toko."
              : "Layanan pembayaran lagi gangguan. Coba lagi beberapa menit lagi.",
        },
        502,
      );
    }
    // Error Supabase berupa objek {message, code, details}, bukan Error biasa.
    const e = err as { message?: string; code?: string; details?: string };
    console.error("[checkout] unexpected:", e?.code ?? "", e?.message ?? err, e?.details ?? "");
    return reply(
      { ok: false, code: "server", message: "Ada gangguan di sistem kami. Coba lagi sebentar." },
      500,
    );
  }
}
