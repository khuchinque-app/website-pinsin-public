import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { createUsersWorkflow } from "@medusajs/medusa/core-flows"
import { ADMIN_ROLES, getActorId, normalizeRole, type AdminRole } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { isRole, type Role } from "../../../../lib/permissions"

/**
 * GET /admin/rbac/users — list admin users and their effective role.
 * POST /admin/rbac/users — create a staff member.
 * Superadmin only (enforced in src/api/middlewares.ts).
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const userService = req.scope.resolve(Modules.USER)
  const users = await userService.listUsers(
    {},
    { select: ["id", "email", "first_name", "last_name", "metadata", "created_at"] }
  )

  res.json({
    users: users.map((user) => ({
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role: normalizeRole(user.metadata?.role),
      disabled: user.metadata?.disabled === true,
      created_at: user.created_at,
    })),
    count: users.length,
    roles: ADMIN_ROLES,
  })
}

const MIN_PASSWORD = 12

/**
 * POST /admin/rbac/users
 * body: { email, first_name?, last_name?, role, password? }
 *
 * Creates the Medusa user, then the emailpass identity, and links the two.
 * The password is never returned: if the caller does not supply one, the
 * superadmin must supply it (Medusa has no force-change-on-first-login flag,
 * so a generated password would have to be handed over anyway).
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const firstName = typeof body.first_name === "string" ? body.first_name.trim() : ""
  const lastName = typeof body.last_name === "string" ? body.last_name.trim() : ""
  const requestedRole = body.role
  const password = typeof body.password === "string" ? body.password : ""

  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Email tidak valid.")
  }
  if (!isRole(requestedRole)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Peran harus salah satu dari: ${ADMIN_ROLES.join(", ")}.`
    )
  }
  if (password.length < MIN_PASSWORD) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Password minimal ${MIN_PASSWORD} karakter.`
    )
  }

  const userService = req.scope.resolve(Modules.USER)
  const existing = await userService.listUsers({ email }, { select: ["id"] })
  if (existing.length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Email ini sudah dipakai anggota lain."
    )
  }

  const { result } = await createUsersWorkflow(req.scope).run({
    input: {
      users: [
        {
          email,
          first_name: firstName || null,
          last_name: lastName || null,
          metadata: { role: requestedRole as Role },
        },
      ],
    },
  })
  const user = result[0]

  const authService = req.scope.resolve(Modules.AUTH)
  const registered = await authService.register("emailpass", {
    body: { email, password },
  })
  if (!registered.success || !registered.authIdentity) {
    // Roll back the user so a half-created member cannot linger.
    await userService.deleteUsers([user.id])
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      `Gagal membuat kredensial login: ${registered.error ?? "unknown error"}`
    )
  }

  await authService.updateAuthIdentities({
    id: registered.authIdentity.id,
    app_metadata: { user_id: user.id },
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "user.created",
    entity: "user",
    entity_id: user.id,
    details: { email, role: requestedRole },
    ip: req.ip ?? null,
  })

  res.status(201).json({
    user: {
      id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      role: requestedRole,
      disabled: false,
    },
  })
}
