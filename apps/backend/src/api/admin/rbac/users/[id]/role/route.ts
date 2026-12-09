import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import {
  ADMIN_ROLES,
  getActorId,
  normalizeRole,
  type AdminRole,
} from "../../../../../../lib/roles"
import { recordAudit } from "../../../../../../lib/audit"

/**
 * POST /admin/rbac/users/:id/role  body: { role: "superadmin" | "admin" }
 *
 * The only way to promote/demote an admin. Superadmin only, audited, and it
 * refuses to demote the last remaining superadmin.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const userId = req.params.id
  const requested = (req.body as { role?: string })?.role

  if (!requested || !ADMIN_ROLES.includes(requested as AdminRole)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Role harus salah satu dari: ${ADMIN_ROLES.join(", ")}.`
    )
  }
  const role = requested as AdminRole

  const userService = req.scope.resolve(Modules.USER)
  const user = await userService.retrieveUser(userId, {
    select: ["id", "email", "metadata"],
  })

  const currentRole = normalizeRole(user.metadata?.role)

  if (currentRole === "superadmin" && role !== "superadmin") {
    const allUsers = await userService.listUsers({}, { select: ["id", "metadata"] })
    const superadmins = allUsers.filter(
      (candidate) => normalizeRole(candidate.metadata?.role) === "superadmin"
    )
    if (superadmins.length <= 1) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Tidak bisa menurunkan superadmin terakhir. Angkat superadmin lain terlebih dahulu."
      )
    }
  }

  const updated = await userService.updateUsers({
    id: user.id,
    metadata: { ...(user.metadata ?? {}), role },
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    actor_email: null,
    action: "user.role_changed",
    entity: "user",
    entity_id: user.id,
    details: {
      from: currentRole,
      to: role,
      target_email: user.email,
    },
    ip: req.ip ?? null,
  })

  res.json({
    user: {
      id: updated.id,
      email: updated.email,
      role,
    },
  })
}
