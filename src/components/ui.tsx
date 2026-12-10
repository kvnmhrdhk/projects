import Link from "next/link";

/** Banner kecil penanda mode testing, dipakai di semua halaman. */
export function TestingBanner() {
  return (
    <div className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-center text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
      Mode testing. Pembayaran belum aktif, jangan transfer uang beneran.
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
      <Link
        href="/"
        className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
      >
        Toko<span className="text-emerald-600 dark:text-emerald-400">.</span>
      </Link>
      <span className="text-sm text-zinc-500 dark:text-zinc-400">
        Produk digital
      </span>
    </header>
  );
}

/** Satu pola buat semua state kosong / error, biar konsisten. */
export function StateMessage({
  title,
  body,
  action,
  tone = "neutral",
}: {
  title: string;
  body: string;
  action?: { label: string; href: string };
  tone?: "neutral" | "error";
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={
        "flex flex-col items-start gap-3 rounded-xl border px-6 py-8 " +
        (tone === "error"
          ? "border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/30"
          : "border-zinc-200 dark:border-zinc-800")
      }
    >
      <h2
        className={
          "text-base font-semibold " +
          (tone === "error"
            ? "text-red-800 dark:text-red-300"
            : "text-zinc-900 dark:text-zinc-50")
        }
      >
        {title}
      </h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{body}</p>
      {action && (
        <a
          href={action.href}
          className="mt-1 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          {action.label}
        </a>
      )}
    </div>
  );
}

/** Pesan error standar berdasarkan penyebabnya. */
export function LoadError({
  reason,
  retryHref,
}: {
  reason: "config" | "network";
  retryHref: string;
}) {
  if (reason === "config") {
    return (
      <StateMessage
        tone="error"
        title="Tokonya belum tersambung ke database"
        body="Kunci Supabase belum diisi di Environment Variables Vercel. Ini urusan pengelola web, bukan kamu."
      />
    );
  }
  return (
    <StateMessage
      tone="error"
      title="Produk gagal dimuat"
      body="Koneksinya lagi bermasalah, entah dari sisi kami atau internetmu. Coba muat ulang sebentar lagi."
      action={{ label: "Muat ulang", href: retryHref }}
    />
  );
}
