import "server-only";

/**
 * Dipanggil SEKALI saat order baru berubah jadi PAID.
 * Tempat nyolokin aksi setelah bayar:
 *   - Fase 6: kirim email (Resend)
 *   - Fase 7: catat ke Google Sheets
 * Error di sini gak boleh bikin status PAID batal, jadi semuanya ditangkap.
 */
export async function onOrderPaid(orderCode: string) {
  try {
    console.info("[onOrderPaid]", orderCode, "lunas. (email & Sheets menyusul)");
  } catch (err) {
    console.error("[onOrderPaid] gagal:", orderCode, err);
  }
}
