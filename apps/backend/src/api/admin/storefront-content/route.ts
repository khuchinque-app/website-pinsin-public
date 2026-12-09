import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"

/**
 * GET  /admin/storefront-content — all slides, announcements and the promo
 *      settings (including inactive rows) for the admin editor.
 * POST /admin/storefront-content — update promo/footer settings.
 *
 * Any authenticated admin may edit storefront copy; it cannot move money or
 * change payment details.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const [slides, announcements, settings] = await Promise.all([
    service.listHeroSlides({}, { order: { rank: "ASC" } }),
    service.listAnnouncements({}, { order: { rank: "ASC" } }),
    service.getSettings(),
  ])
  res.json({ hero_slides: slides, announcements, settings })
}

const SETTING_FIELDS = [
  "promo_title",
  "promo_text",
  "promo_cta_label",
  "promo_cta_url",
  "promo_image_url",
  "footer_note",
  "trust_items",
] as const

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const patch: Record<string, unknown> = {}
  for (const field of SETTING_FIELDS) {
    if (body[field] !== undefined) patch[field] = body[field]
  }
  if (!Object.keys(patch).length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Tidak ada perubahan yang dikirim."
    )
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const settings = await service.getSettings()
  const updated = await service.updateStorefrontSettings({
    id: settings.id,
    ...(patch as Parameters<StorefrontContentService["updateStorefrontSettings"]>[0]),
    updated_by: getActorId(req),
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "storefront_content.updated",
    entity: "storefront_setting",
    entity_id: String(settings.id),
    details: { changes: Object.keys(patch) },
    ip: req.ip ?? null,
  })

  res.json({ settings: updated })
}
