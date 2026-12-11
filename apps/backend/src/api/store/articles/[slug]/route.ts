import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"

/** GET /store/articles/:slug — one published article (body sanitized). */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const article = await service.getPublicArticle(String(req.params.slug))
  if (!article) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Artikel tidak ditemukan.")
  }
  res.setHeader("Cache-Control", "public, max-age=60")
  res.json({ article })
}
