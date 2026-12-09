import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"
import { sanitizeText } from "../../../lib/sanitize"

/**
 * GET  /admin/store-status — is the shop accepting orders right now?
 * POST /admin/store-status — open or close it. Closing the shop does not take
 *      the catalogue offline; it blocks checkout and shows closed_message.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const settings = await service.getSettings()
  res.json({
    store_status: {
      is_closed: Boolean(settings.is_closed),
      closed_message: settings.closed_message,
    },
  })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const current = await service.getSettings()

  const isClosed =
    body.is_closed === undefined ? Boolean(current.is_closed) : Boolean(body.is_closed)
  const message =
    body.closed_message === undefined
      ? current.closed_message
      : sanitizeText(body.closed_message, 300)

  const updated = await service.updateStorefrontSettings({
    id: current.id,
    is_closed: isClosed,
    closed_message: message,
    updated_by: getActorId(req),
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "store_status.updated",
    entity: "storefront_setting",
    entity_id: String(current.id),
    details: {
      before: {
        is_closed: Boolean(current.is_closed),
        closed_message: current.closed_message,
      },
      after: { is_closed: isClosed, closed_message: message },
    },
    ip: req.ip ?? null,
  })

  res.json({
    store_status: {
      is_closed: Boolean(updated.is_closed),
      closed_message: updated.closed_message,
    },
  })
}
