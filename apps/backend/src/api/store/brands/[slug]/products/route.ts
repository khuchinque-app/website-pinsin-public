import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { BRAND_MODULE } from "../../../../../modules/brand"
import type BrandService from "../../../../../modules/brand/service"

/**
 * GET /store/brands/:slug/products?region_id=...
 * Products linked to a brand, with calculated prices for the region.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const brandService: BrandService = req.scope.resolve(BRAND_MODULE)
  const [brand] = await brandService.listBrands({ slug: req.params.slug })

  if (!brand) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Brand tidak ditemukan.")
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: products } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "title",
      "handle",
      "thumbnail",
      "description",
      "metadata",
      "variants.id",
      "variants.title",
      "variants.sku",
      "variants.calculated_price",
      "*categories",
    ],
    filters: {
      brand: { id: brand.id },
      status: "published",
    } as never,
  })

  res.json({ brand, products })
}
