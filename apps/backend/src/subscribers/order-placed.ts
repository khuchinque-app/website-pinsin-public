import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { Modules } from "@medusajs/framework/utils"
import { PAYMENT_INSTRUCTIONS_MODULE } from "../modules/payment-instructions"
import type PaymentInstructionsService from "../modules/payment-instructions/service"
import { amountDueForOrder } from "../lib/payment-flow"

/**
 * When an order is placed, stamp the manual-payment bookkeeping onto its
 * metadata so the merchant (and the order confirmation page) can see the exact
 * amount to reconcile, even after the settings toggle changes.
 *
 * Metadata only — order totals, tax and shipping are untouched.
 */
export default async function orderPlacedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve("logger")
  const orderService = container.resolve(Modules.ORDER)
  const settingsService: PaymentInstructionsService = container.resolve(
    PAYMENT_INSTRUCTIONS_MODULE
  )

  const settings = await settingsService.getSettings()
  const order = await orderService.retrieveOrder(data.id, {
    select: ["id", "total", "metadata"],
  })

  const storedCode = order.metadata?.unique_code as number | undefined
  const { unique_code, amount_due } = amountDueForOrder(
    Number(order.total ?? 0),
    order.id,
    settings.unique_code_enabled,
    storedCode
  )

  await orderService.updateOrders(order.id, {
    metadata: {
      ...(order.metadata ?? {}),
      unique_code,
      amount_due,
      payment_method: "whatsapp_transfer_qris",
      payment_deadline_hours: settings.payment_deadline_hours,
    },
  })

  logger.info(
    `Order ${order.id}: amount due ${amount_due} (unique code ${unique_code})`
  )
}

export const config: SubscriberConfig = {
  event: "order.placed",
}
