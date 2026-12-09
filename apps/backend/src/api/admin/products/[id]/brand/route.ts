import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { BRAND_MODULE } from "../../../../../modules/brand"
import type BrandService from "../../../../../modules/brand/service"

/**
 * POST /admin/products/:id/brand  { brand_id }
 *
 * Links a product to a brand (module link) and mirrors brand_id/slug/name into
 * the product metadata so list queries and the storefront can filter cheaply.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const productId = req.params.id
  const body = (req.body ?? {}) as { brand_id?: string }
  if (!body.brand_id) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "brand_id wajib diisi.")
  }

  const brandService: BrandService = req.scope.resolve(BRAND_MODULE)
  const [brand] = await brandService.listBrands({ id: body.brand_id })
  if (!brand) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Brand tidak ditemukan.")
  }

  const productService = req.scope.resolve(Modules.PRODUCT)
  const product = await productService.retrieveProduct(productId, {
    select: ["id", "metadata"],
  })

  // A product links to at most one brand. Drop the previous link first.
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const link = req.scope.resolve(ContainerRegistrationKeys.LINK)
  const { data: linked } = await query.graph({
    entity: "product",
    fields: ["id", "brand.id"],
    filters: { id: productId },
  })
  const previousBrandId =
    (linked?.[0] as { brand?: { id?: string } } | undefined)?.brand?.id ??
    (product.metadata?.brand_id as string | undefined)

  if (previousBrandId && previousBrandId !== brand.id) {
    await link.dismiss({
      [Modules.PRODUCT]: { product_id: productId },
      [BRAND_MODULE]: { brand_id: previousBrandId },
    } as never)
  }

  try {
    await link.create({
      [Modules.PRODUCT]: { product_id: productId },
      [BRAND_MODULE]: { brand_id: brand.id },
    } as never)
  } catch (error) {
    // Already linked (idempotent re-run): keep the existing link.
    if (!String((error as Error).message).includes("multiple links")) {
      throw error
    }
  }

  await productService.updateProducts(productId, {
    metadata: {
      ...(product.metadata ?? {}),
      brand_id: brand.id,
      brand_slug: brand.slug,
      brand_name: brand.name,
    },
  })

  res.json({ product_id: productId, brand })
}
