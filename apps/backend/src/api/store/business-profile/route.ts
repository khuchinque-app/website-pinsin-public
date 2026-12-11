import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BUSINESS_PROFILE_MODULE } from "../../../modules/business-profile"
import type BusinessProfileService from "../../../modules/business-profile/service"

/**
 * GET /store/business-profile — public facts only.
 *
 * This is the same payload the static site generator reads. It contains no
 * internal notes, no tokens and no price-list file path, only the fields the
 * owner filled in and the on/off state of public claims.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: BusinessProfileService = req.scope.resolve(
    BUSINESS_PROFILE_MODULE
  )
  const profile = await service.getPublicProfile()
  res.setHeader("Cache-Control", "public, max-age=60")
  res.json({ profile })
}
