import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { cancelOrderWorkflow } from "@medusajs/medusa/core-flows"
import { PAYMENT_INSTRUCTIONS_MODULE } from "../modules/payment-instructions"
import type PaymentInstructionsService from "../modules/payment-instructions/service"
import { recordAudit } from "../lib/audit"

type PendingOrder = {
  id: string
  display_id: string | number | null
  created_at: string
  status: string
  metadata: Record<string, unknown> | null
  payment_collections?: { status?: string | null; captured_amount?: number | null }[]
}

/**
 * Auto-cancels orders that were never paid, and with them releases the
 * inventory reservations Medusa made at checkout.
 *
 * Runs in WORKER mode only (this file is a scheduled job). The deadline is the
 * `payment_deadline_hours` setting maintained by the superadmin (default 24h).
 * Orders with `metadata.payment_hold === true` are skipped so the merchant can
 * keep a specific order open.
 */
export default async function cancelUnpaidOrders(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const settings: PaymentInstructionsService = container.resolve(
    PAYMENT_INSTRUCTIONS_MODULE
  )

  const config = await settings.getSettings()
  const deadlineMs = config.payment_deadline_hours * 60 * 60 * 1000
  const cutoff = Date.now() - deadlineMs

  const { data: orders } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "display_id",
      "created_at",
      "status",
      "metadata",
      "payment_collections.status",
      "payment_collections.captured_amount",
    ],
    filters: {
      status: ["pending"],
    },
  })

  const stale = ((orders ?? []) as unknown as PendingOrder[]).filter((order) => {
    if (order.status === "canceled") return false
    if (order.metadata?.payment_hold === true) return false
    const collections = order.payment_collections ?? []
    const paid = collections.some(
      (collection) =>
        collection.status === "captured" ||
        collection.status === "partially_captured" ||
        Number(collection.captured_amount ?? 0) > 0
    )
    if (paid) return false
    const created = new Date(order.created_at).getTime()
    return Number.isFinite(created) && created < cutoff
  })

  if (!stale.length) {
    return
  }

  for (const order of stale) {
    try {
      await cancelOrderWorkflow(container).run({
        input: {
          order_id: order.id,
          canceled_by: "system:auto-cancel-unpaid",
        },
      })
      await recordAudit(container, {
        actor_id: "system",
        actor_email: null,
        action: "order.auto_canceled",
        entity: "order",
        entity_id: order.id,
        details: {
          display_id: order.display_id,
          reason: `unpaid for more than ${config.payment_deadline_hours}h`,
        },
      })
      logger.info(
        `Auto-canceled unpaid order #${order.display_id} (${order.id})`
      )
    } catch (error) {
      logger.error(
        `Failed to auto-cancel order ${order.id}: ${(error as Error).message}`
      )
    }
  }
}

export const config = {
  name: "auto-cancel-unpaid-orders",
  // Every 15 minutes; the deadline itself is configurable in the admin settings.
  schedule: "*/15 * * * *",
}
