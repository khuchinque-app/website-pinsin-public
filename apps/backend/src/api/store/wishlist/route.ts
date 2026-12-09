import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { WISHLIST_MODULE } from "../../../modules/wishlist"
import type WishlistService from "../../../modules/wishlist/service"

/**
 * GET  /store/wishlist  — the logged-in customer's wishlist with product data.
 * POST /store/wishlist  — { product_id, variant_id? } add (idempotent).
 *
 * Scoped to req.auth_context.actor_id; the middleware in src/api/middlewares.ts
 * requires an authenticated customer.
 */
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const customerId = req.auth_context?.actor_id
  const service: WishlistService = req.scope.resolve(WISHLIST_MODULE)
  const items = await service.listWishlistItems(
    { customer_id: customerId },
    { order: { created_at: "DESC" } }
  )

  if (!items.length) {
    return res.json({ wishlist: [], items: [] })
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: products } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "title",
      "handle",
      "thumbnail",
      "status",
      "variants.id",
      "variants.title",
      "variants.sku",
    ],
    filters: { id: items.map((item) => item.product_id) },
  })

  const byId = new Map(products.map((product) => [product.id, product]))

  res.json({
    wishlist: items.map((item) => ({
      id: item.id,
      product_id: item.product_id,
      variant_id: item.variant_id,
      created_at: item.created_at,
      product: byId.get(item.product_id) ?? null,
    })),
  })
}

export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const customerId = req.auth_context?.actor_id
  const body = req.body as { product_id?: string; variant_id?: string | null }
  if (!body?.product_id) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "product_id wajib diisi."
    )
  }

  const service: WishlistService = req.scope.resolve(WISHLIST_MODULE)
  const [existing] = await service.listWishlistItems({
    customer_id: customerId,
    product_id: body.product_id,
  })

  if (existing) {
    return res.status(200).json({ wishlist_item: existing, existed: true })
  }

  const item = await service.createWishlistItems({
    customer_id: customerId!,
    product_id: body.product_id,
    variant_id: body.variant_id ?? null,
  })

  res.status(201).json({ wishlist_item: item, existed: false })
}
