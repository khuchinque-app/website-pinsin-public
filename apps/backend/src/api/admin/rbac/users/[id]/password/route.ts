import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { getActorId } from "../../../../../../lib/roles"
import { recordAudit } from "../../../../../../lib/audit"

const MIN_PASSWORD = 12

/**
 * POST /admin/rbac/users/:id/password  body: { password }
 *
 * Superadmin sets a new password for a member. Medusa has no
 * "must change at next login" flag, so the password is handed over directly and
 * never returned by this endpoint.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const password = (req.body as { password?: string })?.password || ""
  if (password.length < MIN_PASSWORD) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Password minimal ${MIN_PASSWORD} karakter.`
    )
  }

  const userService = req.scope.resolve(Modules.USER)
  const user = await userService.retrieveUser(req.params.id, {
    select: ["id", "email"],
  })
  if (!user.email) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Akun ini tidak punya email.")
  }

  const authService = req.scope.resolve(Modules.AUTH)
  const updated = await authService.updateProvider("emailpass", {
    entity_id: user.email,
    password,
  })
  if (!updated.success) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Gagal mengganti password. Pastikan akun ini memakai login email/password."
    )
  }

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "user.password_reset",
    entity: "user",
    entity_id: user.id,
    details: { email: user.email },
    ip: req.ip ?? null,
  })

  res.json({ id: user.id, updated: true })
}
