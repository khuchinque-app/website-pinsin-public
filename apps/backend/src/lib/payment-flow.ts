/**
 * Manual payment flow helpers (WhatsApp + bank transfer + static QRIS).
 *
 * The unique 3-digit code exists so the merchant can match an incoming bank
 * transfer to an order. It is stored in order metadata — NOT as a line item or
 * an adjustment — so tax, shipping and order totals stay untouched. The
 * customer transfers `total + unique_code`; the merchant captures `total` in
 * Medusa and reconciles the few rupiah outside the system.
 */

/** Deterministic 3-digit code (100–999) derived from the order id. */
export function uniqueCodeForOrder(orderId: string): number {
  let hash = 2166136261
  for (let index = 0; index < orderId.length; index++) {
    hash ^= orderId.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return 100 + (Math.abs(hash) % 900)
}

export function amountDueForOrder(
  total: number,
  orderId: string,
  uniqueCodeEnabled: boolean,
  storedCode?: number | null
): { unique_code: number; amount_due: number } {
  const code = uniqueCodeEnabled
    ? storedCode ?? uniqueCodeForOrder(orderId)
    : 0
  return { unique_code: code, amount_due: total + code }
}

export function deadlineFor(createdAt: string | Date, hours: number): string {
  const start = new Date(createdAt).getTime()
  return new Date(start + hours * 60 * 60 * 1000).toISOString()
}

/** Formats whole rupiah the Indonesian way: Rp 150.000 */
export function formatIDR(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`
}

export type WhatsAppOrderInput = {
  whatsappNumber: string
  displayId: number | string
  customerName?: string | null
  items: { title: string; quantity: number; total: number }[]
  amountDue: number
  uniqueCode: number
}

/**
 * Builds a wa.me click-to-chat link with a URL-encoded prefilled message.
 * https://faq.whatsapp.com/5913398998672934 (wa.me / click to chat)
 */
export function buildWhatsAppLink(input: WhatsAppOrderInput): string {
  const number = input.whatsappNumber.replace(/[^0-9]/g, "")
  const lines = [
    `Halo, saya ingin konfirmasi pembayaran pesanan #${input.displayId}.`,
    input.customerName ? `Nama: ${input.customerName}` : null,
    "",
    "Rincian pesanan:",
    ...input.items.map(
      (item) => `- ${item.title} x${item.quantity} = ${formatIDR(item.total)}`
    ),
    "",
    `Total transfer: ${formatIDR(input.amountDue)}`,
    input.uniqueCode
      ? `(termasuk kode unik ${input.uniqueCode})`
      : null,
    "",
    "Saya sudah transfer / ingin konfirmasi pembayaran.",
  ].filter((line): line is string => line !== null)

  const text = encodeURIComponent(lines.join("\n"))
  return `https://wa.me/${number}?text=${text}`
}
