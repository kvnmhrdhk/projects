import "server-only";
import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { getAdminSupabase } from "./supabase/admin";
import { MissingEnvError } from "./supabase/public";
import type { Result } from "./products";

export type OrderStatus = "PENDING" | "PAID" | "EXPIRED" | "FAILED";

export type OrderView = {
  order_code: string;
  product_name: string;
  amount: number;
  buyer_name: string;
  buyer_email: string;
  status: OrderStatus;
  created_at: string;
  paid_at: string | null;
  /** true kalau produk punya file yang bisa di-download. */
  has_file: boolean;
};

/** Batas waktu bayar (menit). Dipakai di Snap & ditampilkan ke pembeli. */
export const PAYMENT_EXPIRY_MINUTES = 60;

// Tanpa huruf/angka yang mirip (0/O, 1/I/L) biar gampang dibacakan ke CS.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/**
 * Kode order acak, contoh: TK-20261210-7KQ3M9XP2A
 * Bagian acaknya 10 karakter (~50 bit), jadi gak bisa ditebak-tebak
 * buat ngintip order orang lain.
 */
export function generateOrderCode(now = new Date()) {
  const date = now.toISOString().slice(0, 10).replaceAll("-", "");
  const bytes = randomBytes(10);
  let rand = "";
  for (const b of bytes) rand += ALPHABET[b % ALPHABET.length];
  return `TK-${date}-${rand}`;
}

export const ORDER_CODE_PATTERN = /^TK-\d{8}-[A-Z0-9]{10}$/;

export async function getOrderByCode(
  code: string,
): Promise<Result<OrderView | null>> {
  await connection();
  if (!ORDER_CODE_PATTERN.test(code)) return { ok: true, data: null };

  try {
    const { data, error } = await getAdminSupabase()
      .from("orders")
      .select(
        "order_code, product_name, amount, buyer_name, buyer_email, status, created_at, paid_at, products(file_path)",
      )
      .eq("order_code", code)
      .maybeSingle();

    if (error) {
      console.error("[getOrderByCode]", error.message);
      return { ok: false, reason: "network" };
    }
    if (!data) return { ok: true, data: null };
    const { products, ...rest } = data as typeof data & {
      products: { file_path: string | null } | null;
    };
    return { ok: true, data: { ...(rest as Omit<OrderView, "has_file">), has_file: Boolean(products?.file_path) } };
  } catch (err) {
    if (err instanceof MissingEnvError) {
      console.error("[getOrderByCode]", err.message);
      return { ok: false, reason: "config" };
    }
    console.error("[getOrderByCode]", err);
    return { ok: false, reason: "network" };
  }
}

/** a****@gmail.com, biar email gak kebaca utuh kalau link order dibagikan. */
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  return `${user.slice(0, 1)}${"*".repeat(Math.max(user.length - 1, 3))}@${domain}`;
}
