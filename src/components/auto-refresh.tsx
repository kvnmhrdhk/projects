"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Selama order masih PENDING, cek ulang status tiap beberapa detik.
 * Berhenti sendiri setelah batas waktu, biar gak jalan selamanya.
 */
export function AutoRefresh({
  intervalMs = 5000,
  maxMinutes = 15,
}: {
  intervalMs?: number;
  maxMinutes?: number;
}) {
  const router = useRouter();
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return; // hemat kalau tab gak dilihat
      if (Date.now() - started > maxMinutes * 60_000) {
        clearInterval(id);
        setStopped(true);
        return;
      }
      router.refresh();
    }, intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs, maxMinutes]);

  return (
    <p className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400" aria-live="polite">
      {stopped ? (
        "Pengecekan otomatis berhenti. Tekan \"Muat ulang status\" kalau udah bayar."
      ) : (
        <>
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
          </span>
          Status dicek otomatis tiap beberapa detik.
        </>
      )}
    </p>
  );
}
