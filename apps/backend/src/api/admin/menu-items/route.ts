import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"
import { sanitizeOneOf, sanitizeText, sanitizeUrl } from "../../../lib/sanitize"

const LOCATIONS = ["header", "footer"] as const

/** GET /admin/menu-items — every link, header and footer, active or not. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const items = await service.listMenuItems({}, { order: { rank: "ASC" } })
  res.json({ menu_items: items })
}

/** POST /admin/menu-items — create one link. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const label = sanitizeText(body.label, 60)
  const url = sanitizeUrl(body.url, "")
  if (!label || !url) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Label dan URL menu wajib diisi (URL diawali / atau https://)."
    )
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const item = await service.createMenuItems({
    label,
    url,
    location: sanitizeOneOf(body.location, LOCATIONS, "header"),
    group_label: sanitizeText(body.group_label, 60),
    rank: Number.isFinite(Number(body.rank)) ? Number(body.rank) : 0,
    is_active: body.is_active === undefined ? true : Boolean(body.is_active),
    open_in_new_tab: Boolean(body.open_in_new_tab),
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "menu_item.created",
    entity: "menu_item",
    entity_id: String(item.id),
    details: { label, url, location: item.location },
    ip: req.ip ?? null,
  })

  res.status(201).json({ menu_item: item })
}
