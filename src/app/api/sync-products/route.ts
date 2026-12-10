import { z } from "zod";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { isAuthorizedBySheetsSecret } from "@/lib/sheets";

/**
 * POST /api/sync-products
 * Dipanggil dari Google Sheet (menu "Toko → Publish ke website").
 *
 * Aturan:
 * - Sheet = sumber kebenaran isi produk. Baris dicocokkan lewat kolom slug.
 * - Produk yang dihapus dari Sheet TIDAK dihapus dari database (order lama
 *   masih merujuk ke sana), cukup disembunyikan (is_active = false).
 * - Kalau ada satu baris saja yang salah, TIDAK ADA yang disimpan,
 *   dan daftar kesalahannya dikirim balik ke Sheet per nomor baris.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const Row = z.object({
  row: z.number().int().positive(),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{1,80}$/, "slug cuma boleh huruf kecil, angka, dan strip (-)"),
  name: z.string().trim().min(2, "nama minimal 2 huruf").max(120, "nama maksimal 120 huruf"),
  description: optionalText(1000),
  price: z
    .number({ error: "harga harus angka" })
    .int("harga harus bilangan bulat, tanpa titik/koma")
    .min(1000, "harga minimal Rp1.000")
    .max(100_000_000, "harga kebesaran"),
  is_active: z.boolean({ error: "kolom aktif harus centang (TRUE/FALSE)" }),
  sort_order: z.number().int().min(0).max(100_000).default(0),
  file_path: optionalText(200).refine(
    (v) => v === null || /^[A-Za-z0-9._\/-]+$/.test(v),
    "nama file cuma boleh huruf, angka, titik, strip, garis bawah",
  ),
  image_url: optionalText(500).refine(
    (v) => v === null || /^https:\/\/\S+$/.test(v),
    "link gambar harus diawali https://",
  ),
});

const MAX_PRODUCTS = 500;
const Body = z.object({ products: z.array(z.unknown()) });

export async function POST(request: Request) {
  if (!isAuthorizedBySheetsSecret(request.headers.get("authorization"))) {
    return Response.json({ ok: false, error: "Kunci rahasia salah atau belum diisi." }, { status: 401 });
  }

  const json = await request.json().catch(() => null);
  const body = Body.safeParse(json);
  if (!body.success) {
    return Response.json({ ok: false, error: "Format data dari Sheet gak dikenali." }, { status: 400 });
  }
  if (body.data.products.length > MAX_PRODUCTS) {
    return Response.json(
      {
        ok: false,
        error: `Kebanyakan baris (${body.data.products.length}). Maksimal ${MAX_PRODUCTS} produk sekali publish. Hapus baris kosong di bawah tabel.`,
      },
      { status: 400 },
    );
  }

  // Validasi per baris, kumpulkan semua kesalahan sekaligus.
  const errors: string[] = [];
  const rows: z.infer<typeof Row>[] = [];
  const seen = new Map<string, number>();
  body.data.products.forEach((raw, i) => {
    const rowNo = (raw as { row?: number })?.row ?? i + 2;
    const r = Row.safeParse(raw);
    if (!r.success) {
      const msg = r.error.issues.map((x) => x.message).join("; ");
      errors.push(`Baris ${rowNo}: ${msg}`);
      return;
    }
    const dup = seen.get(r.data.slug);
    if (dup) {
      errors.push(`Baris ${rowNo}: slug "${r.data.slug}" sama dengan baris ${dup}`);
      return;
    }
    seen.set(r.data.slug, r.data.row);
    rows.push(r.data);
  });

  if (errors.length) {
    return Response.json({ ok: false, error: "Ada isian yang perlu dibenerin.", errors }, { status: 422 });
  }

  try {
    const db = getAdminSupabase();

    if (rows.length) {
      const { error } = await db.from("products").upsert(
        rows.map((r) => ({
          slug: r.slug,
          name: r.name,
          description: r.description,
          price: r.price,
          is_active: r.is_active,
          sort_order: r.sort_order,
          file_path: r.file_path,
          image_url: r.image_url,
        })),
        { onConflict: "slug" },
      );
      if (error) throw error;
    }

    // Sembunyikan produk yang udah gak ada di Sheet.
    const { data: existing, error: listError } = await db
      .from("products")
      .select("slug")
      .eq("is_active", true);
    if (listError) throw listError;
    const keep = new Set(rows.map((r) => r.slug));
    const toHide = (existing ?? []).map((p) => p.slug).filter((s) => !keep.has(s));
    if (toHide.length) {
      const { error } = await db.from("products").update({ is_active: false }).in("slug", toHide);
      if (error) throw error;
    }

    const active = rows.filter((r) => r.is_active).length;
    console.info("[sync-products]", { total: rows.length, active, hidden: toHide.length });
    return Response.json({
      ok: true,
      summary: { total: rows.length, active, hiddenBecauseRemoved: toHide.length },
    });
  } catch (err) {
    const e = err as { message?: string; code?: string };
    console.error("[sync-products] gagal:", e?.code ?? "", e?.message ?? err);
    return Response.json(
      { ok: false, error: "Database lagi gak bisa diakses. Coba publish lagi sebentar." },
      { status: 500 },
    );
  }
}
