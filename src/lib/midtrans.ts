import "server-only";
import { MissingEnvError } from "./supabase/public";

function config() {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!serverKey) {
    throw new MissingEnvError("MIDTRANS_SERVER_KEY belum diisi di Vercel.");
  }
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
  return {
    serverKey,
    isProduction,
    snapBase: isProduction
      ? "https://app.midtrans.com/snap/v1"
      : "https://app.sandbox.midtrans.com/snap/v1",
    apiBase: isProduction
      ? "https://api.midtrans.com/v2"
      : "https://api.sandbox.midtrans.com/v2",
  };
}

function authHeader(serverKey: string) {
  // Midtrans: Basic auth, username = server key, password kosong.
  return "Basic " + Buffer.from(serverKey + ":").toString("base64");
}

export class MidtransError extends Error {
  name = "MidtransError";
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export type SnapTransaction = {
  orderCode: string;
  amount: number;
  item: { id: string; name: string; price: number };
  customer: { name: string; email: string };
  finishUrl: string;
  expiryMinutes: number;
};

export async function createSnapTransaction(tx: SnapTransaction) {
  const { serverKey, snapBase } = config();

  const res = await fetch(`${snapBase}/transactions`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authHeader(serverKey),
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: tx.orderCode,
        gross_amount: tx.amount,
      },
      item_details: [
        {
          id: tx.item.id,
          name: tx.item.name.slice(0, 50), // batas Midtrans 50 karakter
          price: tx.item.price,
          quantity: 1,
        },
      ],
      customer_details: {
        first_name: tx.customer.name,
        email: tx.customer.email,
      },
      expiry: { unit: "minutes", duration: tx.expiryMinutes },
      callbacks: { finish: tx.finishUrl },
    }),
    cache: "no-store",
  });

  const body = (await res.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!res.ok || !body.token) {
    throw new MidtransError(
      body.error_messages?.join("; ") ?? `HTTP ${res.status}`,
      res.status,
    );
  }
  return { token: body.token, redirectUrl: body.redirect_url ?? null };
}

/** Dipakai di Fase 4 buat cek ulang status ke Midtrans. */
export async function getTransactionStatus(orderCode: string) {
  const { serverKey, apiBase } = config();
  const res = await fetch(
    `${apiBase}/${encodeURIComponent(orderCode)}/status`,
    {
      headers: {
        Accept: "application/json",
        Authorization: authHeader(serverKey),
      },
      cache: "no-store",
    },
  );
  const body = await res.json().catch(() => null);
  // 404 = transaksi belum dibuat di Midtrans (pembeli belum pilih metode bayar).
  if (res.status === 404 || body?.status_code === "404") {
    return { status_code: "404", order_id: orderCode } as {
      status_code: string;
      transaction_status?: undefined;
      fraud_status?: undefined;
      gross_amount?: undefined;
      payment_type?: undefined;
      transaction_id?: undefined;
      order_id: string;
    };
  }
  if (!res.ok || !body) {
    throw new MidtransError(`Status check gagal: HTTP ${res.status}`, res.status);
  }
  return body as {
    status_code: string;
    transaction_status?: string;
    fraud_status?: string;
    gross_amount?: string;
    payment_type?: string;
    transaction_id?: string;
    order_id: string;
  };
}

/** Info aman buat browser: URL script Snap + client key (memang publik). */
export function snapClientConfig() {
  const isProduction = process.env.MIDTRANS_IS_PRODUCTION === "true";
  return {
    snapSrc: isProduction
      ? "https://app.midtrans.com/snap/snap.js"
      : "https://app.sandbox.midtrans.com/snap/snap.js",
    clientKey: process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? null,
  };
}
