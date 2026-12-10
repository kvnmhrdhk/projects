import "server-only";
import { formatRupiah } from "./products";

export function siteUrl() {
  // Diisi otomatis oleh Vercel (System Environment Variables).
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) return `https://${prod}`;
  return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

function escapeHtml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export type PaidEmailData = {
  orderCode: string;
  productName: string;
  amount: number;
  buyerName: string;
  buyerEmail: string;
  paidAt: string;
};

export function buildPaidEmail(d: PaidEmailData) {
  const orderUrl = `${siteUrl()}/order/${d.orderCode}`;
  const paid = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(d.paidAt));
  const firstName = d.buyerName.split(" ")[0];

  const subject = `Pembayaran lunas: ${d.productName}`;

  const text = [
    `Hai ${firstName},`,
    ``,
    `Pembayaranmu udah kami terima. Filenya bisa di-download di sini:`,
    orderUrl,
    ``,
    `Nomor pesanan : ${d.orderCode}`,
    `Produk        : ${d.productName}`,
    `Total         : ${formatRupiah(d.amount)}`,
    `Dibayar       : ${paid} WIB`,
    ``,
    `Simpan email ini. Link di atas bisa dipakai buat download ulang kapan aja.`,
    `Ada kendala? Balas email ini dengan menyebutkan nomor pesanan.`,
  ].join("\n");

  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#71717a;font-size:14px">${label}</td><td style="padding:6px 0;color:#18181b;font-size:14px;text-align:right">${value}</td></tr>`;

  const html = `<!doctype html>
<html lang="id"><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;padding:32px">
  <tr><td style="font-size:18px;font-weight:600;color:#18181b">Toko<span style="color:#059669">.</span></td></tr>
  <tr><td style="padding-top:24px">
    <span style="display:inline-block;background:#d1fae5;color:#065f46;font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px">Lunas</span>
  </td></tr>
  <tr><td style="padding-top:12px;font-size:22px;font-weight:600;color:#18181b">Hai ${escapeHtml(firstName)}, filenya udah siap.</td></tr>
  <tr><td style="padding-top:8px;font-size:15px;line-height:1.6;color:#52525b">Pembayaranmu udah kami terima. Klik tombol di bawah buat download.</td></tr>
  <tr><td style="padding-top:24px">
    <a href="${orderUrl}" style="display:block;background:#059669;color:#ffffff;text-decoration:none;text-align:center;font-weight:600;font-size:15px;padding:14px 16px;border-radius:8px">Download ${escapeHtml(d.productName)}</a>
  </td></tr>
  <tr><td style="padding-top:24px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e4e4e7;padding-top:12px">
      ${row("Nomor pesanan", `<span style="font-family:monospace">${d.orderCode}</span>`)}
      ${row("Produk", escapeHtml(d.productName))}
      ${row("Total", `<strong>${formatRupiah(d.amount)}</strong>`)}
      ${row("Dibayar", `${paid} WIB`)}
    </table>
  </td></tr>
  <tr><td style="padding-top:24px;font-size:13px;line-height:1.6;color:#71717a">Simpan email ini. Tombol di atas bisa dipakai buat download ulang kapan aja. Ada kendala? Balas email ini dan sebutkan nomor pesanannya.</td></tr>
</table>
</td></tr></table>
</body></html>`;

  return { subject, html, text };
}

/** Kirim email lewat Resend API. Lempar error kalau gagal. */
export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY belum diisi di Vercel.");
  const from = process.env.EMAIL_FROM || "onboarding@resend.dev";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      // Kalau request ini terkirim dua kali, Resend cuma kirim satu email.
      "Idempotency-Key": opts.idempotencyKey,
    },
    body: JSON.stringify({
      from: from.includes("<") ? from : `Toko <${from}>`,
      to: [opts.to],
      // Balasan pembeli diarahkan ke email penjual (kalau diisi).
      ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Resend HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  return (await res.json()) as { id: string };
}
