"use client";

// Jaring pengaman terakhir kalau ada error yang gak tertangani.
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3 px-6 py-16">
      <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
        Ada yang error di halaman ini
      </h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Bukan salahmu. Coba lagi, kalau masih gagal tunggu beberapa menit.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="w-fit rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
      >
        Coba lagi
      </button>
    </main>
  );
}
