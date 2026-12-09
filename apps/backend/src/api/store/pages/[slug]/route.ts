import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"

/**
 * GET /store/pages/:slug — one published page (body already sanitized).
 * Draft pages return 404 so an unfinished page can never leak.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const page = await service.getPublicPage(String(req.params.slug))
  if (!page) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Halaman tidak ditemukan.")
  }
  res.json({ page })
}
