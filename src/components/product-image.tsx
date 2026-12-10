/** Gambar produk dari Sheet. Kalau kosong, tampilkan placeholder gradasi. */
export function ProductImage({
  src,
  alt,
  className,
}: {
  src: string | null;
  alt: string;
  className: string;
}) {
  if (!src) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-emerald-100 to-zinc-100 dark:from-emerald-950 dark:to-zinc-900`}
        aria-hidden="true"
      />
    );
  }
  return (
    // Pakai <img> biasa: sumber gambar bebas (Drive, Supabase Storage, dll) tanpa setting tambahan.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      className={`${className} w-full bg-zinc-100 object-cover dark:bg-zinc-900`}
    />
  );
}
