import "server-only";
import { connection } from "next/server";
import { getPublicSupabase, MissingEnvError } from "./supabase/public";

export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
};

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; reason: "config" | "network" };

const COLUMNS = "id, slug, name, description, price, image_url";

export async function listProducts(): Promise<Result<Product[]>> {
  // Tunggu request beneran masuk: katalog selalu dibaca segar, gak dibekukan saat build.
  await connection();
  try {
    const { data, error } = await getPublicSupabase()
      .from("products")
      .select(COLUMNS)
      .order("sort_order", { ascending: true });

    if (error) {
      console.error("[listProducts]", error.message);
      return { ok: false, reason: "network" };
    }
    return { ok: true, data: data ?? [] };
  } catch (err) {
    return failure("listProducts", err);
  }
}

export async function getProductBySlug(
  slug: string,
): Promise<Result<Product | null>> {
  // Slug cuma boleh huruf kecil, angka, dan strip. Selain itu langsung "tidak ditemukan".
  await connection();
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return { ok: true, data: null };

  try {
    const { data, error } = await getPublicSupabase()
      .from("products")
      .select(COLUMNS)
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      console.error("[getProductBySlug]", error.message);
      return { ok: false, reason: "network" };
    }
    return { ok: true, data };
  } catch (err) {
    return failure("getProductBySlug", err);
  }
}

function failure(where: string, err: unknown): { ok: false; reason: "config" | "network" } {
  if (err instanceof MissingEnvError) {
    console.error(`[${where}]`, err.message);
    return { ok: false, reason: "config" };
  }
  console.error(`[${where}]`, err);
  return { ok: false, reason: "network" };
}

export function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}
