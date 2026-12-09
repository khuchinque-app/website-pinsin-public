import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"

/**
 * GET /store/storefront-content
 * Hero slides, top-bar announcements, promo banner copy and trust badges.
 * Everything here is managed from the Admin API (see /admin/storefront-content).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  res.json(await service.getPublicContent())
}
