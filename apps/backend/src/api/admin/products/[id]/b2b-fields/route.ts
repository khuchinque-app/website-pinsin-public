import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { getActorId } from "../../../../../lib/roles"
import { recordAudit } from "../../../../../lib/audit"

const PRODUCT_KEYS = [
  "shelf_life",
  "halal_reference",
  "pirt_reference",
  "shipping_notes",
  "packaging_note",
  "custom_order",
] as const

const VARIANT_KEYS = ["moq", "units_per_pack", "pack_weight_grams"] as const

const text = (value: unknown, max = 300) => {
  if (typeof value !== "string") return null
  const trimmed = value.trim().slice(0, max)
  return trimmed.length ? trimmed : null
}

const positiveInt = (value: unknown) => {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

/**
 * POST /admin/products/:id/b2b-fields — wholesale attributes stored in
 * Medusa-native metadata (no schema change, no parallel pricing table).
 *
 * Only metadata is touched: prices, inventory and links stay with Medusa.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const productId = String(req.params.id)
  const body = (req.body ?? {}) as Record<string, unknown>
  const productService = req.scope.resolve(Modules.PRODUCT)

  const product = await productService.retrieveProduct(productId, {
    relations: ["variants"],
  })

  const currentMetadata = { ...(product.metadata || {}) } as Record<string, unknown>
  const incoming = { ...((body.metadata ?? {}) as Record<string, unknown>) }

  for (const key of PRODUCT_KEYS) {
    if (key === "custom_order") {
      if (key in incoming) currentMetadata[key] = Boolean(incoming[key])
      continue
    }
    if (key in incoming) {
      const value = text(incoming[key], 300)
      if (value) currentMetadata[key] = value
      else delete currentMetadata[key]
    }
  }

  await productService.updateProducts(productId, {
    metadata: currentMetadata,
  })

  const variants = Array.isArray(body.variants) ? body.variants : []
  for (const entry of variants as Record<string, unknown>[]) {
    const variantId = text(entry.id, 80)
    if (!variantId) continue
    const variant = (product.variants || []).find((item) => item.id === variantId)
    if (!variant) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Varian tidak termasuk produk ini."
      )
    }
    const variantMetadata = { ...(variant.metadata || {}) } as Record<string, unknown>
    for (const key of VARIANT_KEYS) {
      if (!(key in entry)) continue
      const value = positiveInt(entry[key])
      if (value) variantMetadata[key] = value
      else delete variantMetadata[key]
    }
    await productService.updateProductVariants(variantId, {
      metadata: variantMetadata,
    })
  }

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "product.b2b_fields_updated",
    entity: "product",
    entity_id: productId,
    details: { variants: variants.length },
    ip: req.ip ?? null,
  })

  res.json({ ok: true, metadata: currentMetadata })
}
