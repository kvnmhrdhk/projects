import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Client Supabase pakai PUBLISHABLE key.
 * Aksesnya dibatasi RLS: cuma bisa baca produk yang aktif.
 * Dipakai buat nampilin katalog.
 */
export function getPublicSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new MissingEnvError(
      "NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi di Vercel.",
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export class MissingEnvError extends Error {
  name = "MissingEnvError";
}
