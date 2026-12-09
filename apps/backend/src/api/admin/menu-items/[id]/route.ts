import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"
import { getActorId } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { sanitizeOneOf, sanitizeText, sanitizeUrl } from "../../../../lib/sanitize"

const LOCATIONS = ["header", "footer"] as const

/** POST /admin/menu-items/:id — update one link. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const patch: Record<string, unknown> = { id: req.params.id }

  if (body.label !== undefined) {
    const label = sanitizeText(body.label, 60)
    if (!label) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "Label wajib diisi.")
    }
    patch.label = label
  }
  if (body.url !== undefined) {
    const url = sanitizeUrl(body.url, "")
    if (!url) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "URL diawali / atau https://."
      )
    }
    patch.url = url
  }
  if (body.location !== undefined) {
    patch.location = sanitizeOneOf(body.location, LOCATIONS, "header")
  }
  if (body.group_label !== undefined) {
    patch.group_label = sanitizeText(body.group_label, 60)
  }
  if (body.rank !== undefined) {
    patch.rank = Number.isFinite(Number(body.rank)) ? Number(body.rank) : 0
  }
  if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active)
  if (body.open_in_new_tab !== undefined) {
    patch.open_in_new_tab = Boolean(body.open_in_new_tab)
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const item = await service.updateMenuItems(patch as Parameters<StorefrontContentService["updateMenuItems"]>[0])

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "menu_item.updated",
    entity: "menu_item",
    entity_id: String(req.params.id),
    details: { changes: Object.keys(patch).filter((key) => key !== "id") },
    ip: req.ip ?? null,
  })

  res.json({ menu_item: item })
}

/** DELETE /admin/menu-items/:id */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  await service.deleteMenuItems(req.params.id)

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "menu_item.deleted",
    entity: "menu_item",
    entity_id: String(req.params.id),
    ip: req.ip ?? null,
  })

  res.json({ id: req.params.id, object: "menu_item", deleted: true })
}

function item(patch: Record<string, unknown>) {
  return patch as Parameters<StorefrontContentService["updateMenuItems"]>[0]
}
