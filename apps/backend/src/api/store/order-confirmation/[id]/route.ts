import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { PAYMENT_INSTRUCTIONS_MODULE } from "../../../../modules/payment-instructions"
import type PaymentInstructionsService from "../../../../modules/payment-instructions/service"
import {
  amountDueForOrder,
  buildWhatsAppLink,
  deadlineFor,
} from "../../../../lib/payment-flow"

type ConfirmationOrder = {
  id: string
  display_id: string | number | null
  email: string | null
  created_at: string
  currency_code: string
  total: number
  status: string
  metadata: Record<string, unknown> | null
  items: { title: string; quantity: number; total: number }[]
  shipping_address?: {
    first_name?: string | null
    last_name?: string | null
    city?: string | null
  } | null
  payment_collections?: {
    status?: string | null
    amount?: number | null
    captured_amount?: number | null
  }[]
}

/**
 * GET /store/order-confirmation/:id
 *
 * Public by design: the order id is an unguessable ULID and this is the page a
 * guest sees right after checkout. It only exposes what is printed on a receipt
 * (display id, items, totals, masked email) plus the merchant's payment details.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const id = req.params.id

  const { data } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "display_id",
      "email",
      "created_at",
      "currency_code",
      "total",
      "status",
      "metadata",
      "items.title",
      "items.quantity",
      "items.total",
      "items.unit_price",
      "shipping_address.first_name",
      "shipping_address.last_name",
      "shipping_address.city",
      "payment_collections.status",
      "payment_collections.amount",
      "payment_collections.captured_amount",
    ],
    filters: { id },
  })

  const order = data?.[0] as unknown as ConfirmationOrder | undefined
  if (!order) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Pesanan tidak ditemukan."
    )
  }

  const service: PaymentInstructionsService = req.scope.resolve(
    PAYMENT_INSTRUCTIONS_MODULE
  )
  const settings = await service.getPublicSettings()

  const { unique_code, amount_due } = amountDueForOrder(
    Number(order.total ?? 0),
    order.id,
    settings.unique_code_enabled,
    order.metadata?.unique_code as number | undefined
  )

  const customerName =
    (order.metadata?.customer_name as string | undefined) ??
    ([order.shipping_address?.first_name, order.shipping_address?.last_name]
      .filter(Boolean)
      .join(" ") ||
      null)

  const items = (order.items ?? []).map((item) => ({
    title: item.title,
    quantity: item.quantity,
    total: Number(item.total ?? 0),
  }))

  const whatsappLink = buildWhatsAppLink({
    whatsappNumber: settings.whatsapp_number,
    displayId: String(order.display_id ?? ""),
    customerName,
    items,
    amountDue: amount_due,
    uniqueCode: unique_code,
  })

  const collections = order.payment_collections ?? []
  const captured = collections.some(
    (collection) =>
      collection.status === "captured" ||
      collection.status === "partially_captured" ||
      Number(collection.captured_amount ?? 0) >= Number(order.total ?? 0)
  )
  const paymentState =
    collections[0]?.status ?? (captured ? "captured" : "awaiting")

  res.json({
    order: {
      id: order.id,
      display_id: order.display_id,
      created_at: order.created_at,
      currency_code: order.currency_code,
      total: Number(order.total ?? 0),
      payment_status: paymentState,
      status: order.status,
      email: maskEmail(order.email),
      items,
    },
    payment: {
      ...settings,
      amount_due: amount_due,
      unique_code: unique_code,
      deadline: deadlineFor(order.created_at, settings.payment_deadline_hours),
      whatsapp_link: whatsappLink,
      already_paid: captured,
    },
  })
}

function maskEmail(email?: string | null): string | null {
  if (!email) return null
  const [name, domain] = email.split("@")
  if (!domain) return null
  const visible = name.slice(0, 2)
  return `${visible}${"*".repeat(Math.max(name.length - 2, 1))}@${domain}`
}
