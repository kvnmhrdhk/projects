import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { LoadError, SiteHeader, TestingBanner } from "@/components/ui";
import { getOrderByCode, maskEmail, PAYMENT_EXPIRY_MINUTES, type OrderStatus } from "@/lib/orders";
import { formatRupiah } from "@/lib/products";
import { reconcileOrder } from "@/lib/reconcile";

export const metadata = {
  title: "Status pesanan",
  robots: { index: false, follow: false }, // halaman order jangan masuk Google
};

export default function OrderPage(props: PageProps<"/order/[code]">) {
  return (
    <>
      <TestingBanner />
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 pb-16 pt-4">
        <Suspense fallback={<OrderSkeleton />}>
          <OrderDetail params={props.params} searchParams={props.searchParams} />
        </Suspense>
      </main>
    </>
  );
}

const STATUS_COPY: Record<
  OrderStatus,
  { badge: string; badgeClass: string; title: string; body: string }
> = {
  PENDING: {
    badge: "Menunggu pembayaran",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    title: "Tinggal selesaikan pembayarannya",
    body: `Bayar sebelum ${PAYMENT_EXPIRY_MINUTES} menit sejak pesanan dibuat. Kalau udah bayar, halaman ini berubah sendiri dalam beberapa detik.`,
  },
  PAID: {
    badge: "Lunas",
    badgeClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    title: "Pembayaran berhasil",
    body: "Makasih! Filenya bisa langsung di-download di bawah. Link yang sama juga kami kirim ke emailmu.",
  },
  EXPIRED: {
    badge: "Kedaluwarsa",
    badgeClass: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    title: "Waktu bayarnya udah habis",
    body: "Pesanan ini otomatis dibatalkan dan kamu gak ditagih. Kalau masih mau, buat pesanan baru.",
  },
  FAILED: {
    badge: "Gagal",
    badgeClass: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300",
    title: "Pembayarannya gak berhasil",
    body: "Gak ada dana yang terpotong. Coba buat pesanan baru dengan metode pembayaran lain.",
  },
};

const DOWNLOAD_ERRORS: Record<string, string> = {
  unpaid: "File baru bisa di-download setelah pembayaran lunas.",
  nofile: "File produk ini lagi disiapkan penjual. Kami kirim ke emailmu begitu siap.",
  error: "Download gagal dimulai. Coba klik sekali lagi, atau tunggu beberapa menit.",
};

async function OrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await params;
  const sp = await searchParams;
  const downloadError =
    typeof sp.download === "string" ? DOWNLOAD_ERRORS[sp.download] : undefined;
  let result = await getOrderByCode(code);

  // Jaring pengaman: kalau masih PENDING, tanya langsung ke Midtrans
  // (siapa tahu webhook-nya telat atau gagal masuk).
  if (result.ok && result.data?.status === "PENDING") {
    try {
      const { changed } = await reconcileOrder(code);
      if (changed) result = await getOrderByCode(code);
    } catch (err) {
      const e = err as { message?: string };
      console.warn("[order page] reconcile gagal, tampilkan status terakhir:", e?.message ?? err);
    }
  }

  if (!result.ok) return <LoadError reason={result.reason} retryHref={`/order/${code}`} />;
  if (!result.data) notFound();

  const order = result.data;
  const copy = STATUS_COPY[order.status];
  const created = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(order.created_at));

  return (
    <>
      <section className="flex flex-col items-start gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${copy.badgeClass}`}>
          {copy.badge}
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {copy.title}
        </h1>
        <p className="text-zinc-600 dark:text-zinc-400">{copy.body}</p>
      </section>

      {downloadError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
        >
          {downloadError}
        </p>
      )}

      {order.status === "PAID" &&
        (order.has_file ? (
          <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <a
              href={`/api/download/${order.order_code}`}
              className="w-full rounded-lg bg-emerald-600 px-4 py-3 text-center font-medium text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
            >
              Download {order.product_name}
            </a>
            <p className="text-center text-xs text-emerald-800 dark:text-emerald-300">
              Bisa di-download ulang kapan aja dari halaman ini. Simpan link halamannya, ya.
            </p>
          </div>
        ) : (
          <p className="rounded-xl border border-zinc-200 p-5 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            File produk ini lagi disiapkan penjual. Kami kirim ke emailmu begitu siap.
          </p>
        ))}

      {order.status === "PENDING" && <AutoRefresh />}

      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 rounded-xl border border-zinc-200 p-5 text-sm dark:border-zinc-800">
        <Row label="Nomor pesanan" value={<span className="font-mono">{order.order_code}</span>} />
        <Row label="Produk" value={order.product_name} />
        <Row label="Total" value={<span className="font-semibold">{formatRupiah(order.amount)}</span>} />
        <Row label="Atas nama" value={order.buyer_name} />
        <Row label="Email" value={maskEmail(order.buyer_email)} />
        <Row label="Dibuat" value={`${created} WIB`} />
      </dl>

      <div className="flex flex-col gap-2 sm:flex-row">
        {order.status === "PENDING" && (
          <a href={`/order/${order.order_code}`} className={secondaryBtn}>
            Muat ulang status
          </a>
        )}
        <Link href="/" className={secondaryBtn}>
          {order.status === "EXPIRED" || order.status === "FAILED"
            ? "Pilih produk lagi"
            : "Kembali ke toko"}
        </Link>
      </div>

      <p className="text-xs text-zinc-500 dark:text-zinc-400">
        Simpan nomor pesanan di atas. Kalau ada kendala, sebutkan nomor ini ke penjual.
      </p>
    </>
  );
}

const secondaryBtn =
  "rounded-lg border border-zinc-300 px-4 py-2.5 text-center text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-50 dark:hover:bg-zinc-900";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <>
      <dt className="text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="text-zinc-900 dark:text-zinc-50">{value}</dd>
    </>
  );
}

function OrderSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4" aria-hidden="true">
      <div className="h-6 w-40 rounded-full bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-7 w-3/4 rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-40 rounded-xl bg-zinc-100 dark:bg-zinc-900" />
    </div>
  );
}
