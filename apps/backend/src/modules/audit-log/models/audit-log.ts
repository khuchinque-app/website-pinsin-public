import { model } from "@medusajs/framework/utils"

/**
 * Append-only audit trail for sensitive changes (roles, payment instructions,
 * order cancellations performed by automation). Plain admins can never write
 * to this table directly — only server-side code records entries.
 */
const AuditLog = model.define("audit_log", {
  id: model.id().primaryKey(),
  actor_id: model.text().nullable(),
  actor_email: model.text().nullable(),
  action: model.text(),
  entity: model.text().nullable(),
  entity_id: model.text().nullable(),
  details: model.json().nullable(),
  ip: model.text().nullable(),
})

export default AuditLog
