import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { AUDIT_LOG_MODULE } from "../../../modules/audit-log"
import type AuditLogService from "../../../modules/audit-log/service"

/** GET /admin/audit-logs — superadmin only, newest first. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: AuditLogService = req.scope.resolve(AUDIT_LOG_MODULE)
  const limit = Math.min(Number(req.query.limit ?? 100), 500)

  const [logs, count] = await service.listAndCountAuditLogs(
    {},
    { take: limit, order: { created_at: "DESC" } }
  )

  res.json({ audit_logs: logs, count })
}
