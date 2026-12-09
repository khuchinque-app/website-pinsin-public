import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { normalizeRole } from "../../../../lib/roles"

/**
 * GET /admin/rbac/users — list admin users and their effective role.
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
      created_at: user.created_at,
    })),
    count: users.length,
  })
}
