import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

const LOW_STOCK_THRESHOLD = 5

/**
 * GET /admin/dashboard — the three numbers the owner checks every morning:
 * orders waiting for payment, orders placed today, and variants running out.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  const startOfDay = new Date()
  startOfDay.setHours(0, 0, 0, 0)

  const [unpaid, awaiting, today, variants] = await Promise.all([
    query.graph({
      entity: "order",
      fields: ["id"],
      // Pending orders are the ones still waiting for a manual transfer.
      filters: { status: "pending" },
      pagination: { take: 1, skip: 0 },
    }),
    query.graph({
      entity: "order",
      fields: ["id"],
      filters: { status: "requires_action" },
      pagination: { take: 1, skip: 0 },
    }),
    query.graph({
      entity: "order",
      fields: ["id"],
      filters: { created_at: { $gte: startOfDay.toISOString() } },
      pagination: { take: 1, skip: 0 },
    }),
    query.graph({
      entity: "product_variant",
      fields: ["id", "title", "sku", "inventory_quantity", "manage_inventory"],
      pagination: { take: 500, skip: 0 },
    }),
  ])

  const lowStock = (variants.data as Record<string, unknown>[])
    .filter((variant) => {
      if (!variant.manage_inventory) return false
      const quantity = Number(variant.inventory_quantity)
      return Number.isFinite(quantity) && quantity <= LOW_STOCK_THRESHOLD
    })
    .slice(0, 20)
    .map((variant) => ({
      id: variant.id,
      title: variant.title,
      sku: variant.sku,
      inventory_quantity: Number(variant.inventory_quantity),
    }))

  res.json({
    unpaid_orders: unpaid.metadata?.count ?? unpaid.data.length,
    awaiting_payment_orders: awaiting.metadata?.count ?? awaiting.data.length,
    todays_orders: today.metadata?.count ?? today.data.length,
    low_stock: lowStock,
    low_stock_threshold: LOW_STOCK_THRESHOLD,
  })
}
