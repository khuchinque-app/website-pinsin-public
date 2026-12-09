import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"
import { sanitizeText } from "../../../lib/sanitize"

/**
 * GET  /admin/product-highlights — products with their featured flag and badge.
 * POST /admin/product-highlights — set those two values on one product.
 *
 * Stored in the product's own metadata (`featured_rank`, `badge`) so the
 * storefront gets them from the normal Store API product list. Commerce data is
 * written through the core workflow, not a raw service call.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "title", "handle", "thumbnail", "metadata"],
    pagination: { take: 200, skip: 0 },
  })

  const products = data
    .map((product: Record<string, unknown>) => {
      const metadata = (product.metadata ?? {}) as Record<string, unknown>
      return {
        id: product.id,
        title: product.title,
        handle: product.handle,
        thumbnail: product.thumbnail,
        badge: metadata.badge ?? null,
        featured_rank:
          metadata.featured_rank === undefined || metadata.featured_rank === null
            ? null
            : Number(metadata.featured_rank),
      }
    })
    .sort((a: Record<string, unknown>, b: Record<string, unknown>) => {
      const rankA = a.featured_rank === null ? 9999 : Number(a.featured_rank)
      const rankB = b.featured_rank === null ? 9999 : Number(b.featured_rank)
      return rankA - rankB
    })

  res.json({ products })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const productId = String(body.product_id ?? "")
  if (!productId) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "product_id wajib diisi.")
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "title", "metadata"],
    filters: { id: productId },
  })
  const product = data?.[0]
  if (!product) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Produk tidak ditemukan.")
  }

  const metadata: Record<string, unknown> = { ...(product.metadata ?? {}) }

  if (body.badge !== undefined) {
    const badge = sanitizeText(body.badge, 40)
    if (badge) metadata.badge = badge
    else delete metadata.badge
  }

  if (body.featured_rank !== undefined) {
    if (body.featured_rank === null || body.featured_rank === "") {
      delete metadata.featured_rank
    } else {
      const rank = Number(body.featured_rank)
      if (!Number.isFinite(rank) || rank < 0 || rank > 1000) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "Urutan unggulan harus angka 0-1000."
        )
      }
      metadata.featured_rank = rank
    }
  }

  await updateProductsWorkflow(req.scope).run({
    input: { products: [{ id: productId, metadata }] },
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "product_highlight.updated",
    entity: "product",
    entity_id: productId,
    details: {
      badge: metadata.badge ?? null,
      featured_rank: metadata.featured_rank ?? null,
    },
    ip: req.ip ?? null,
  })

  res.json({
    product: {
      id: productId,
      badge: metadata.badge ?? null,
      featured_rank: metadata.featured_rank ?? null,
    },
  })
}
