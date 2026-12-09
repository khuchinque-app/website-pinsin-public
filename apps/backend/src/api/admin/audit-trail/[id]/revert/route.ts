import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { AUDIT_LOG_MODULE } from "../../../../../modules/audit-log"
import type AuditLogService from "../../../../../modules/audit-log/service"
import { STOREFRONT_CONTENT_MODULE } from "../../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../../modules/storefront-content/service"
import { PAYMENT_INSTRUCTIONS_MODULE } from "../../../../../modules/payment-instructions"
import type PaymentInstructionsService from "../../../../../modules/payment-instructions/service"
import { getActorId } from "../../../../../lib/roles"
import { recordAudit } from "../../../../../lib/audit"

/**
 * POST /admin/audit-trail/:id/revert — undo one recorded change.
 *
 * Only the entries that carry a usable "before" snapshot can be reverted:
 * theme, page content, store open/closed and payment details. Every revert is
 * itself audited, so a revert can be reverted. Superadmin only (the whole
 * /admin/audit-trail path is guarded in middlewares.ts).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const auditService: AuditLogService = req.scope.resolve(AUDIT_LOG_MODULE)
  const entry = await auditService.retrieveAuditLog(req.params.id)
  const details = (entry.details ?? {}) as Record<string, unknown>

  if (!details.before) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Entri ini tidak menyimpan isi sebelumnya, jadi tidak bisa dikembalikan."
    )
  }

  let reverted: unknown
  switch (entry.action) {
    case "theme.updated": {
      const service: StorefrontContentService = req.scope.resolve(
        STOREFRONT_CONTENT_MODULE
      )
      const theme = await service.getTheme()
      reverted = await service.updateThemeSettings({
        id: theme.id,
        ...(details.before as Record<string, unknown>),
        updated_by: getActorId(req),
      } as unknown as Parameters<StorefrontContentService["updateThemeSettings"]>[0])
      break
    }
    case "page.updated":
    case "page.published":
    case "page.unpublished": {
      const service: StorefrontContentService = req.scope.resolve(
        STOREFRONT_CONTENT_MODULE
      )
      const before = details.before as Record<string, unknown>
      reverted = await service.updateContentPages({
        id: entry.entity_id as string,
        title: before.title as string | undefined,
        body_html: before.body_html as string | undefined,
        updated_by: getActorId(req),
      } as unknown as Parameters<StorefrontContentService["updateContentPages"]>[0])
      break
    }
    case "store_status.updated": {
      const service: StorefrontContentService = req.scope.resolve(
        STOREFRONT_CONTENT_MODULE
      )
      const before = details.before as Record<string, unknown>
      const settings = await service.getSettings()
      reverted = await service.updateStorefrontSettings({
        id: settings.id,
        is_closed: Boolean(before.is_closed),
        closed_message: (before.closed_message as string | null) ?? null,
        updated_by: getActorId(req),
      })
      break
    }
    case "payment_instructions.updated": {
      const service: PaymentInstructionsService = req.scope.resolve(
        PAYMENT_INSTRUCTIONS_MODULE
      )
      const changes = (details.changes ?? {}) as Record<
        string,
        { from: unknown }
      >
      const patch: Record<string, unknown> = {}
      for (const [field, change] of Object.entries(changes)) {
        patch[field] = change?.from ?? null
      }
      reverted = await service.saveSettings(
        patch,
        getActorId(req) ?? "unknown"
      )
      break
    }
    default:
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Aksi "${entry.action}" belum mendukung pengembalian.`
      )
  }

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "audit.reverted",
    entity: entry.entity,
    entity_id: entry.entity_id,
    details: {
      reverted_entry: entry.id,
      reverted_action: entry.action,
      before: details.after ?? null,
      after: details.before,
    },
    ip: req.ip ?? null,
  })

  res.json({ reverted: true, action: entry.action, result: reverted })
}
