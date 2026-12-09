import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"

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

/** POST /admin/storefront-content/slides — create a hero slide. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  if (!body.title) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Judul slide wajib diisi.")
  }

  const payload: Record<string, unknown> = {}
  for (const field of FIELDS) {
    if (body[field] !== undefined) payload[field] = body[field]
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const slide = await service.createHeroSlides(payload as never)
  res.status(201).json({ hero_slide: slide })
}
