import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { resolveActor } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { executeWriteAction, isWriteActionKey } from "../../../../assistant/actions"

/**
 * POST /admin/assistant/action  body: { target, params }
 *
 * Runs a change the staff member explicitly approved in the chat bubble.
 * Nothing here is trusted: role, action key, field names and lengths are all
 * re-validated by executeWriteAction, and every run is audited.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const actor = await resolveActor(req)
  if (!actor) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Sesi admin tidak valid. Silakan login ulang."
    )
  }

  const body = (req.body ?? {}) as { target?: unknown; params?: unknown }
  if (!isWriteActionKey(body.target)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Aksi tidak dikenal.")
  }
  const params =
    body.params && typeof body.params === "object"
      ? (body.params as Record<string, unknown>)
      : {}

  const result = await executeWriteAction(req, actor.role, body.target, params)

  await recordAudit(req.scope, {
    actor_id: actor.id,
    action: result.ok ? "assistant.action_applied" : "assistant.action_failed",
    entity: "admin_user",
    entity_id: actor.id ?? "unknown",
    details: {
      target: body.target,
      ok: result.ok,
      message: result.message.slice(0, 200),
    },
    ip: req.ip ?? null,
  })

  if (!result.ok) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, result.message)
  }

  res.json({ ok: true, message: result.message })
}
