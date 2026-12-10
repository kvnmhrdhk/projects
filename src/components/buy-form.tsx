"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CheckoutResponse } from "@/app/api/checkout/route";

type SnapResult = { order_id?: string; transaction_status?: string };
type SnapCallbacks = {
  onSuccess?: (r: SnapResult) => void;
  onPending?: (r: SnapResult) => void;
  onError?: (r: SnapResult) => void;
  onClose?: () => void;
};
declare global {
  interface Window {
    snap?: { pay: (token: string, cb: SnapCallbacks) => void };
  }
}

let snapPromise: Promise<void> | null = null;
function loadSnap(src: string, clientKey: string | null): Promise<void> {
  if (window.snap) return Promise.resolve();
  if (!clientKey) return Promise.reject(new Error("client key kosong"));
  if (!snapPromise) {
    snapPromise = new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.setAttribute("data-client-key", clientKey);
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        snapPromise = null; // biar bisa dicoba lagi
        s.remove();
        reject(new Error("gagal memuat snap.js"));
      };
      document.body.appendChild(s);
    });
  }
  return snapPromise;
}

type Phase =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "paying"; token: string; orderCode: string }
  | { kind: "closed"; token: string; orderCode: string }
  | { kind: "error"; message: string };

export function BuyForm({
  slug,
  priceLabel,
  snapSrc,
  clientKey,
}: {
  slug: string;
  priceLabel: string;
  /** URL script Snap (Sandbox/Production), ditentukan server dari env. */
  snapSrc: string;
  clientKey: string | null;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({});
  const [snapState, setSnapState] = useState<"loading" | "ready" | "failed">("loading");

  // Muat script Snap (sekali per halaman, dipakai ulang antar produk).
  useEffect(() => {
    let alive = true;
    loadSnap(snapSrc, clientKey).then(
      () => alive && setSnapState("ready"),
      () => alive && setSnapState("failed"),
    );
    return () => {
      alive = false;
    };
  }, [snapSrc, clientKey]);

  function openSnap(token: string, orderCode: string) {
    if (!window.snap) {
      setPhase({
        kind: "error",
        message: "Halaman pembayaran gagal dimuat. Cek koneksi internet, lalu muat ulang.",
      });
      return;
    }
    setPhase({ kind: "paying", token, orderCode });
    const goToOrder = () => router.push(`/order/${orderCode}`);
    window.snap.pay(token, {
      onSuccess: goToOrder,
      onPending: goToOrder, // VA/QRIS: nomor bayar udah terbit, tinggal dibayar
      onError: () =>
        setPhase({
          kind: "error",
          message: "Pembayaran ditolak. Coba metode lain atau ulangi dari awal.",
        }),
      onClose: () => setPhase({ kind: "closed", token, orderCode }),
    });
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();

    // Validasi cepat di browser (server tetap validasi ulang).
    const errs: typeof fieldErrors = {};
    if (name.length < 2) errs.name = "Nama minimal 2 huruf.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "Format emailnya belum benar.";
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;

    setPhase({ kind: "submitting" });
    let data: CheckoutResponse;
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, name, email }),
      });
      data = await res.json();
    } catch {
      setPhase({
        kind: "error",
        message: "Gak bisa nyambung ke server. Cek internetmu, lalu coba lagi.",
      });
      return;
    }

    if (!data.ok) {
      if (data.fields) setFieldErrors(data.fields);
      setPhase({ kind: "error", message: data.message });
      return;
    }
    openSnap(data.token, data.orderCode);
  }

  const busy = phase.kind === "submitting" || phase.kind === "paying";

  if (phase.kind === "closed") {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
        <p className="font-medium text-zinc-900 dark:text-zinc-50">Pembayaran belum selesai</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Pesananmu masih kami simpan selama 60 menit. Lanjutkan sebelum waktunya habis.
        </p>
        <button
          type="button"
          onClick={() => openSnap(phase.token, phase.orderCode)}
          className={primaryBtn}
        >
          Lanjutkan pembayaran
        </button>
        <a
          href={`/order/${phase.orderCode}`}
          className="text-center text-sm text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Lihat status pesanan
        </a>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
    >
      <Field
        label="Nama"
        name="name"
        autoComplete="name"
        placeholder="Nama lengkap"
        error={fieldErrors.name}
        disabled={busy}
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="kamu@email.com"
        hint="Link download dan bukti bayar dikirim ke sini."
        error={fieldErrors.email}
        disabled={busy}
      />

      {phase.kind === "error" && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
        >
          {phase.message}
        </p>
      )}
      {snapState === "failed" && (
        <p
          role="alert"
          className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
        >
          Halaman pembayaran gagal dimuat. Matikan ad-blocker atau cek internet, lalu muat ulang.
        </p>
      )}

      <button type="submit" disabled={busy || snapState !== "ready"} className={primaryBtn}>
        {phase.kind === "submitting"
          ? "Menyiapkan pembayaran…"
          : phase.kind === "paying"
            ? "Menunggu pembayaran…"
            : snapState === "loading"
              ? "Memuat…"
              : `Bayar ${priceLabel}`}
      </button>
      <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
        Bisa bayar pakai QRIS, transfer virtual account, atau e-wallet.
      </p>
    </form>
  );
}

const primaryBtn =
  "w-full rounded-lg bg-emerald-600 px-4 py-3 font-medium text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400";

function Field({
  label,
  name,
  error,
  hint,
  ...rest
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `f-${name}`;
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
        {label}
      </label>
      <input
        id={id}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={
          "rounded-lg border bg-transparent px-3 py-2.5 text-zinc-900 outline-none placeholder:text-zinc-400 focus:ring-2 disabled:opacity-60 dark:text-zinc-50 " +
          (error
            ? "border-red-400 focus:ring-red-500/30"
            : "border-zinc-300 focus:border-emerald-500 focus:ring-emerald-500/30 dark:border-zinc-700")
        }
        {...rest}
      />
      {error ? (
        <p id={`${id}-err`} className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
