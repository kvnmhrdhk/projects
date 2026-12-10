import Link from "next/link";
import { formatRupiah, type Product } from "@/lib/products";
import { ProductImage } from "./product-image";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/produk/${product.slug}`}
      className="group flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 transition-colors hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:border-zinc-800 dark:hover:border-zinc-600"
    >
      <ProductImage src={product.image_url} alt={product.name} className="aspect-[4/3] rounded-lg" />
      <h3 className="font-medium text-zinc-900 group-hover:underline dark:text-zinc-50">
        {product.name}
      </h3>
      {product.description && (
        <p className="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
          {product.description}
        </p>
      )}
      <p className="mt-auto font-semibold text-zinc-900 dark:text-zinc-50">
        {formatRupiah(product.price)}
      </p>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div
      className="flex animate-pulse flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800"
      aria-hidden="true"
    >
      <div className="aspect-[4/3] rounded-lg bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-4 w-3/4 rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-3 w-full rounded bg-zinc-100 dark:bg-zinc-900" />
      <div className="h-4 w-1/3 rounded bg-zinc-100 dark:bg-zinc-900" />
    </div>
  );
}
