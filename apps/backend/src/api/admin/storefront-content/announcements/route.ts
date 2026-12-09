import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"

/** POST /admin/storefront-content/announcements — add a top-bar item. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  if (!body.text) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Teks wajib diisi.")
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const announcement = await service.createAnnouncements({
    text: String(body.text),
    icon: body.icon ? String(body.icon) : null,
    rank: Number(body.rank ?? 0),
    is_active: body.is_active !== false,
  })
  res.status(201).json({ announcement })
}
