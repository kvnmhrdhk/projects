import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LoadError, SiteHeader, TestingBanner } from "@/components/ui";
import { formatRupiah, getProductBySlug } from "@/lib/products";

export default function ProductPage(props: PageProps<"/produk/[slug]">) {
  return (
    <>
      <TestingBanner />
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 pb-16">
        <Link
          href="/"
          className="w-fit pt-2 text-sm text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          ← Semua produk
        </Link>
        <Suspense fallback={<DetailSkeleton />}>
          <ProductDetail params={props.params} />
        </Suspense>
      </main>
    </>
  );
}

async function ProductDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getProductBySlug(slug);

  if (!result.ok) {
    return <LoadError reason={result.reason} retryHref={`/produk/${slug}`} />;
  }
  if (!result.data) notFound();

  const product = result.data;

  return (
    <article className="flex flex-col gap-6">
      <div
        className="aspect-[16/9] rounded-xl bg-gradient-to-br from-emerald-100 to-zinc-100 dark:from-emerald-950 dark:to-zinc-900"
        aria-hidden="true"
      />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {product.name}
        </h1>
        <p className="text-xl font-semibold text-zinc-900 dark:text-zinc-50">
          {formatRupiah(product.price)}
        </p>
      </div>
      {product.description && (
        <p className="text-zinc-600 dark:text-zinc-400">{product.description}</p>
      )}

      {/* Tombol beli aktif di Fase 3 (checkout Midtrans). */}
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
        <button
          type="button"
          disabled
          className="w-full cursor-not-allowed rounded-lg bg-zinc-200 px-4 py-3 font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
        >
          Beli sekarang
        </button>
        <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
          Checkout menyusul. Lagi disambungkan ke pembayaran.
        </p>
      </div>
    </article>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-hidden="true">
      <div className="aspect-[16/9] rounded-xl bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-6 w-2/3 rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-5 w-1/4 rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-4 w-full rounded bg-zinc-100 dark:bg-zinc-900" />
    </div>
  );
}
