import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../modules/brand"
import type BrandService from "../../../modules/brand/service"

/** GET /store/brands — active brands for the storefront "Brand" menu. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const brandService: BrandService = req.scope.resolve(BRAND_MODULE)
  const brands = await brandService.listBrands(
    { is_active: true },
    { order: { rank: "ASC" } }
  )
  res.json({ brands, count: brands.length })
}
