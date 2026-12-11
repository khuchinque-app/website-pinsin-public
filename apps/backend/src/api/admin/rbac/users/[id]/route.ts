import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { getActorId, normalizeRole } from "../../../../../lib/roles"
import { recordAudit } from "../../../../../lib/audit"

/**
 * DELETE /admin/rbac/users/:id — remove a staff member.
 *
 * Refuses to remove yourself and refuses to remove the last superadmin. The
 * emailpass identity is deleted first so the login can never outlive the user.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const userId = req.params.id
  const actorId = getActorId(req)

  if (actorId === userId) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Anda tidak bisa menghapus akun sendiri."
    )
  }

  const userService = req.scope.resolve(Modules.USER)
  const user = await userService.retrieveUser(userId, {
    select: ["id", "email", "metadata"],
  })

  if (normalizeRole(user.metadata?.role) === "superadmin") {
    const allUsers = await userService.listUsers({}, { select: ["id", "metadata"] })
    const superadmins = allUsers.filter(
      (candidate) => normalizeRole(candidate.metadata?.role) === "superadmin"
    )
    if (superadmins.length <= 1) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Tidak bisa menghapus superadmin terakhir."
      )
    }
  }

  const authService = req.scope.resolve(Modules.AUTH)
  if (user.email) {
    const identities = await authService.listProviderIdentities({
      entity_id: user.email,
      provider: "emailpass",
    })
    if (identities.length) {
      await authService.deleteProviderIdentities(identities.map((identity) => identity.id))
    }
  }
  await userService.deleteUsers([user.id])

  await recordAudit(req.scope, {
    actor_id: actorId,
    action: "user.deleted",
    entity: "user",
    entity_id: user.id,
    details: { email: user.email },
    ip: req.ip ?? null,
  })

  res.json({ id: user.id, deleted: true })
}
