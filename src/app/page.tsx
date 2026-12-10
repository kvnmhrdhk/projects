import { Suspense } from "react";
import { ProductCard, ProductCardSkeleton } from "@/components/product-card";
import { LoadError, SiteHeader, StateMessage, TestingBanner } from "@/components/ui";
import { listProducts } from "@/lib/products";

export default function Home() {
  return (
    <>
      <TestingBanner />
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 pb-16">
        <section className="flex flex-col gap-2 pt-6">
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Bayar, langsung dapat.
          </h1>
          <p className="max-w-xl text-zinc-600 dark:text-zinc-400">
            Template dan e-book siap pakai. Selesai bayar, link download langsung
            muncul dan dikirim ke emailmu.
          </p>
        </section>

        <Suspense fallback={<ProductGridSkeleton />}>
          <ProductGrid />
        </Suspense>
      </main>
    </>
  );
}

// Dibaca tiap request (tanpa cache), jadi perubahan dari Sheets nanti langsung kelihatan.
async function ProductGrid() {
  const result = await listProducts();

  if (!result.ok) return <LoadError reason={result.reason} retryHref="/" />;

  if (result.data.length === 0) {
    return (
      <StateMessage
        title="Belum ada produk yang dijual"
        body="Produk baru lagi disiapkan. Mampir lagi nanti, ya."
      />
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {result.data.map((product) => (
        <li key={product.id} className="flex">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  );
}

function ProductGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">Memuat produk…</span>
      {[0, 1, 2].map((i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
