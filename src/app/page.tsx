const phases = [
  { label: "Web online di Vercel", done: true },
  { label: "Database produk (Supabase)", done: false },
  { label: "Checkout (Midtrans Sandbox)", done: false },
  { label: "Webhook pembayaran", done: false },
  { label: "Download produk digital", done: false },
  { label: "Email konfirmasi (Resend)", done: false },
  { label: "Kelola konten via Google Sheets", done: false },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <span className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
          Mode testing
        </span>
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Tokonya lagi dirakit.
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          Produk dan pembayaran belum aktif. Halaman ini nunjukin progres
          pembangunan web, satu fase demi satu fase.
        </p>
      </header>

      <ol className="flex flex-col gap-3">
        {phases.map((phase, i) => (
          <li
            key={phase.label}
            className="flex items-center gap-3 rounded-lg border border-zinc-200 px-4 dark:border-zinc-800 py-3"
          >
            <span
              className={
                phase.done
                  ? "flex size-6 items-center justify-center rounded-full bg-emerald-600 text-xs font-semibold text-white"
                  : "flex size-6 items-center justify-center rounded-full border border-zinc-300 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400"
              }
              aria-hidden="true"
            >
              {phase.done ? "✓" : i + 1}
            </span>
            <span className={phase.done ? "text-zinc-900 dark:text-zinc-50" : "text-zinc-500 dark:text-zinc-400"}>
              {phase.label}
            </span>
            <span className="sr-only">
              {phase.done ? "(selesai)" : "(belum)"}
            </span>
          </li>
        ))}
      </ol>
    </main>
  );
}
