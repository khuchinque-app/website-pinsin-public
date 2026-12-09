import type { MedusaContainer } from "@medusajs/framework/types"
import { AUDIT_LOG_MODULE } from "../modules/audit-log"
import type AuditLogService from "../modules/audit-log/service"

export type AuditEntry = {
  actor_id?: string | null
  actor_email?: string | null
  action: string
  entity?: string | null
  entity_id?: string | null
  details?: Record<string, unknown> | null
  ip?: string | null
}

/**
 * Appends an entry to the audit log. Never throws: a failing audit write must
 * not break the operation the merchant just performed, but it is logged.
 */
export async function recordAudit(
  container: MedusaContainer,
  entry: AuditEntry
): Promise<void> {
  try {
    const auditService: AuditLogService = container.resolve(AUDIT_LOG_MODULE)
    await auditService.createAuditLogs({
      actor_id: entry.actor_id ?? null,
      actor_email: entry.actor_email ?? null,
      action: entry.action,
      entity: entry.entity ?? null,
      entity_id: entry.entity_id ?? null,
      details: entry.details ?? null,
      ip: entry.ip ?? null,
    })
  } catch (error) {
    const logger = container.resolve("logger") as {
      error: (message: string) => void
    }
    logger.error(
      `Failed to write audit log (${entry.action}): ${(error as Error).message}`
    )
  }
}
