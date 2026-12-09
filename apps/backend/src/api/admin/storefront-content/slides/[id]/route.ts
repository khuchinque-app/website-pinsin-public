import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { STOREFRONT_CONTENT_MODULE } from "../../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../../modules/storefront-content/service"

const FIELDS = [
  "title",
  "subtitle",
  "eyebrow",
  "badge",
  "image_url",
  "cta_label",
  "cta_url",
  "rank",
  "is_active",
] as const

/** POST /admin/storefront-content/slides/:id — update or deactivate a slide. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const payload: Record<string, unknown> = { id: req.params.id }
  for (const field of FIELDS) {
    if (body[field] !== undefined) payload[field] = body[field]
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const slide = await service.updateHeroSlides(payload as never)
  res.json({ hero_slide: slide })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  await service.deleteHeroSlides(req.params.id)
  res.json({ id: req.params.id, deleted: true })
}
