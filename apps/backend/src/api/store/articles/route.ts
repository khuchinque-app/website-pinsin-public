import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"

/**
 * GET /store/articles — published Pusat Edukasi articles only.
 * Drafts are filtered in the service, so an unfinished article never leaks.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const articles = await service.getPublicArticles()
  res.setHeader("Cache-Control", "public, max-age=60")
  res.json({ articles })
}
