import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"
import { sanitizeThemePatch } from "../../../lib/theme"

/**
 * GET  /admin/theme — the current look (logo, colours, font, button shape).
 * POST /admin/theme — save it. Every value is validated; colours must be hex,
 *      fonts/buttons must be from the safe list, URLs must be local or https.
 *
 * Any admin may change the look. It cannot move money or change contact data.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  res.json({ theme: await service.getTheme() })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const patch = sanitizeThemePatch(body)
  if (!Object.keys(patch).length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Tidak ada perubahan yang dikirim."
    )
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const current = await service.getTheme()
  const updated = await service.updateThemeSettings({
    id: current.id,
    ...(patch as Parameters<StorefrontContentService["updateThemeSettings"]>[0]),
    updated_by: getActorId(req),
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "theme.updated",
    entity: "theme_setting",
    entity_id: String(current.id),
    details: {
      changes: Object.keys(patch),
      before: {
        logo_url: current.logo_url,
        primary_color: current.primary_color,
        secondary_color: current.secondary_color,
        accent_color: current.accent_color,
        bg_color: current.bg_color,
        text_color: current.text_color,
        font_key: current.font_key,
        button_style: current.button_style,
      },
      after: patch,
    },
    ip: req.ip ?? null,
  })

  res.json({ theme: updated })
}
