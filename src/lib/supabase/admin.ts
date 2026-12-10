import "server-only";
import { createClient } from "@supabase/supabase-js";
import { MissingEnvError } from "./public";

/**
 * Client Supabase pakai SECRET key. Bisa nembus RLS.
 * HANYA boleh dipakai di server (route handler / server action).
 * `import "server-only"` di atas bikin build gagal kalau file ini
 * gak sengaja ke-import ke komponen browser.
 *
 * Dipakai mulai Fase 3 (bikin & update order).
 */
export function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new MissingEnvError(
      "NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diisi di Vercel.",
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
