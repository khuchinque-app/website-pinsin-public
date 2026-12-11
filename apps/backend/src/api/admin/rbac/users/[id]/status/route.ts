import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { getActorId, normalizeRole } from "../../../../../../lib/roles"
import { recordAudit } from "../../../../../../lib/audit"

const MIN_PASSWORD = 12

/**
 * POST /admin/rbac/users/:id/status  body: { disabled: boolean, password? }
 *
 * Medusa users have no built-in "disabled" flag, so this is honest about how it
 * works: disabling DELETES the emailpass login (the user row, role and audit
 * history stay). Re-enabling needs a new password, because the old one is gone.
 *
 * Guards: cannot disable yourself, cannot disable the last superadmin.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as { disabled?: unknown; password?: unknown }
  const disabled = body.disabled === true
  const password = typeof body.password === "string" ? body.password : ""

  const userService = req.scope.resolve(Modules.USER)
  const user = await userService.retrieveUser(req.params.id, {
    select: ["id", "email", "metadata"],
  })

  if (disabled) {
    if (getActorId(req) === user.id) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "Anda tidak bisa menonaktifkan akun sendiri.")
    }
    if (normalizeRole(user.metadata?.role) === "superadmin") {
      const allUsers = await userService.listUsers({}, { select: ["id", "metadata"] })
      const active = allUsers.filter(
        (candidate) =>
          normalizeRole(candidate.metadata?.role) === "superadmin" &&
          candidate.metadata?.disabled !== true
      )
      if (active.length <= 1) {
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "Tidak bisa menonaktifkan superadmin aktif terakhir."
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
        await authService.deleteProviderIdentities(
          identities.map((identity) => identity.id)
        )
      }
    }
  } else {
    if (password.length < MIN_PASSWORD) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Untuk mengaktifkan kembali, isi password baru (minimal ${MIN_PASSWORD} karakter).`
      )
    }
    const authService = req.scope.resolve(Modules.AUTH)
    const registered = await authService.register("emailpass", {
      body: { email: user.email, password },
    })
    if (!registered.success || !registered.authIdentity) {
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        `Gagal membuat login baru: ${registered.error ?? "unknown error"}`
      )
    }
    await authService.updateAuthIdentities({
      id: registered.authIdentity.id,
      app_metadata: { user_id: user.id },
    })
  }

  const updated = await userService.updateUsers({
    id: user.id,
    metadata: { ...(user.metadata ?? {}), disabled },
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: disabled ? "user.disabled" : "user.enabled",
    entity: "user",
    entity_id: user.id,
    details: { email: user.email },
    ip: req.ip ?? null,
  })

  res.json({
    user: { id: updated.id, email: updated.email, disabled },
  })
}
