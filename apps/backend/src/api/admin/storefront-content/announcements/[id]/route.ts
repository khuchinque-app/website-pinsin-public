import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { STOREFRONT_CONTENT_MODULE } from "../../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../../modules/storefront-content/service"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const payload: Record<string, unknown> = { id: req.params.id }
  for (const field of ["text", "icon", "rank", "is_active"]) {
    if (body[field] !== undefined) payload[field] = body[field]
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  res.json({ announcement: await service.updateAnnouncements(payload as never) })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  await service.deleteAnnouncements(req.params.id)
  res.json({ id: req.params.id, deleted: true })
}
