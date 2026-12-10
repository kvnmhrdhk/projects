import { SiteHeader, StateMessage, TestingBanner } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <TestingBanner />
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 pb-16 pt-6">
        <StateMessage
          title="Halamannya gak ketemu"
          body="Mungkin produknya udah gak dijual, atau link-nya salah ketik."
          action={{ label: "Lihat semua produk", href: "/" }}
        />
      </main>
    </>
  );
}
