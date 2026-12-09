import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BRAND_MODULE } from "../../../../modules/brand"
import type BrandService from "../../../../modules/brand/service"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const payload: Record<string, unknown> = { id: req.params.id }
  for (const field of [
    "name",
    "slug",
    "logo_url",
    "description",
    "rank",
    "is_active",
    "metadata",
  ]) {
    if (body[field] !== undefined) payload[field] = body[field]
  }

  const service: BrandService = req.scope.resolve(BRAND_MODULE)
  res.json({ brand: await service.updateBrands(payload as never) })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service: BrandService = req.scope.resolve(BRAND_MODULE)
  await service.deleteBrands(req.params.id)
  res.json({ id: req.params.id, deleted: true })
}
