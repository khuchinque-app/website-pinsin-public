import { convertToLocale } from "@lib/util/money"
import QRCode from "qrcode"

type PaymentInfo = {
  order: {
    display_id: number
    total: number
    payment_status: string | null
  }
  payment: {
    bank_name: string | null
    bank_account_number: string | null
    bank_account_holder: string | null
    qris_image_url: string | null
    whatsapp_number: string
    amount_due: number
    unique_code: number
    deadline: string
    whatsapp_link: string
    payment_deadline_hours: number
    already_paid: boolean
  }
}

const BACKEND_URL = (
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL || "http://localhost:9000"
).replace(/\/$/, "")

async function getPaymentInfo(orderId: string): Promise<PaymentInfo | null> {
  try {
    const response = await fetch(
      `${BACKEND_URL}/store/order-confirmation/${orderId}`,
      {
        headers: {
          "x-publishable-api-key":
            process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || "",
        },
        cache: "no-store",
      }
    )
    if (!response.ok) return null
    return (await response.json()) as PaymentInfo
  } catch {
    return null
  }
}

/**
 * "Bayar via WhatsApp / Transfer / QRIS" panel shown on the order page.
 * Reads the merchant's payment settings from the backend (never hardcoded, so
 * only a superadmin can change where the money goes) and renders the WhatsApp
 * confirmation link plus a scannable QR of the same link.
 */
export default async function ManualPayment({
  orderId,
  currencyCode = "idr",
}: {
  orderId: string
  currencyCode?: string
}) {
  const info = await getPaymentInfo(orderId)
  if (!info) return null

  const { payment } = info
  if (payment.already_paid) {
    return (
      <div className="border rounded-lg p-6 bg-green-50 border-green-200 small:max-w-2xl">
        <h2 className="text-xl font-semibold text-ui-fg-base">
          Pembayaran sudah diterima
        </h2>
        <p className="text-ui-fg-subtle mt-2">
          Terima kasih. Pesanan Anda akan segera diproses.
        </p>
      </div>
    )
  }

  const qrDataUrl = await QRCode.toDataURL(payment.whatsapp_link, {
    width: 320,
    margin: 1,
  })

  const money = (amount: number) =>
    convertToLocale({ amount, currency_code: currencyCode })

  return (
    <div className="flex flex-col gap-4 small:max-w-2xl" id="pembayaran">
      <h2 className="text-2xl font-semibold text-ui-fg-base">
        Instruksi pembayaran
      </h2>
      <div className="border rounded-lg p-4 bg-ui-bg-subtle">
        <p className="text-ui-fg-base">
          Total yang harus dibayar:{" "}
          <strong>{money(payment.amount_due)}</strong>
        </p>
        {payment.unique_code ? (
          <p className="text-ui-fg-subtle text-sm mt-1">
            Termasuk kode unik <strong>{payment.unique_code}</strong> — transfer
            harus tepat sampai 3 angka terakhir agar mudah dicocokkan.
          </p>
        ) : null}
        <p className="text-ui-fg-subtle text-sm mt-1">
          Batas pembayaran:{" "}
          {new Date(payment.deadline).toLocaleString("id-ID", {
            timeZone: "Asia/Jakarta",
          })}
        </p>
      </div>

      <div className="border rounded-lg p-4">
        <h3 className="font-semibold text-ui-fg-base mb-2">Transfer bank</h3>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <span className="text-ui-fg-subtle">Bank</span>
          <span>{payment.bank_name || "[BELUM DIISI]"}</span>
          <span className="text-ui-fg-subtle">Nomor rekening</span>
          <span className="font-mono">
            {payment.bank_account_number || "-"}
          </span>
          <span className="text-ui-fg-subtle">Atas nama</span>
          <span>{payment.bank_account_holder || "-"}</span>
        </div>
      </div>

      <div className="border rounded-lg p-4 flex flex-col gap-2">
        <h3 className="font-semibold text-ui-fg-base">QRIS</h3>
        {payment.qris_image_url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={payment.qris_image_url}
              alt="QRIS merchant"
              className="w-64 h-64 object-contain"
            />
            <p className="text-ui-fg-subtle text-sm">
              Masukkan nominal {money(payment.amount_due)} setelah scan.
            </p>
          </>
        ) : (
          <p className="text-ui-fg-subtle text-sm">
            Gambar QRIS belum diunggah oleh admin.
          </p>
        )}
      </div>

      <div className="border rounded-lg p-4 flex flex-col gap-3">
        <h3 className="font-semibold text-ui-fg-base">
          Konfirmasi via WhatsApp
        </h3>
        <a
          href={payment.whatsapp_link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center rounded-md bg-green-600 px-4 py-3 text-white font-semibold"
        >
          Konfirmasi via WhatsApp
        </a>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={qrDataUrl}
          alt="QR berisi link WhatsApp konfirmasi pesanan"
          className="w-48 h-48"
        />
        <p className="text-ui-fg-subtle text-xs">
          Scan QR ini dari HP untuk membuka WhatsApp dengan detail pesanan.
        </p>
      </div>
    </div>
  )
}
