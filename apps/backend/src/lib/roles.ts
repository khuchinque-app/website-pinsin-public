import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"

/**
 * Open-source permission layer (Medusa RBAC is Enterprise-only, so we do not use it).
 *
 * The role lives on the admin user itself, in `user.metadata.role`:
 *   - "superadmin" — everything
 *   - "admin"      — operations only
 *   - missing/anything else — treated as "admin" (least privilege)
 *
 * Roles are enforced by the API middleware below, never by hiding UI. The
 * Medusa Admin dashboard will still render some menu items for plain admins;
 * clicking them returns 403 from this layer. See docs/ROLES.md.
 */
export const ADMIN_ROLES = ["superadmin", "admin"] as const
export type AdminRole = (typeof ADMIN_ROLES)[number]

export type Actor = {
  id: string | null
  email: string | null
  role: AdminRole
}

export function normalizeRole(value: unknown): AdminRole {
  return value === "superadmin" ? "superadmin" : "admin"
}

/**
 * Resolves the authenticated admin user from the request. Returns null when
 * the request was authenticated by an API key (no user actor) — callers treat
 * that as the least-privileged role.
 */
/** Medusa attaches the authenticated actor to the request after its auth middleware. */
export type RequestWithAuth = MedusaRequest & {
  auth_context?: { actor_id?: string; actor_type?: string }
}

export function getActorId(req: MedusaRequest): string | null {
  return (req as RequestWithAuth).auth_context?.actor_id ?? null
}

export async function resolveActor(req: MedusaRequest): Promise<Actor | null> {
  const authContext = (req as RequestWithAuth).auth_context
  const userId = authContext?.actor_id
  if (!userId || (authContext?.actor_type && authContext.actor_type !== "user")) {
    return null
  }

  const userService = req.scope.resolve(Modules.USER)
  const user = await userService.retrieveUser(userId, {
    select: ["id", "email", "metadata"],
  })

  return {
    id: user.id,
    email: user.email ?? null,
    role: normalizeRole(user.metadata?.role),
  }
}

/**
 * 403s every caller that is not a superadmin. Applied by route matcher in
 * src/api/middlewares.ts, after Medusa's own authentication middleware.
 */
export async function requireSuperadmin(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  let actor: Actor | null = null
  try {
    actor = await resolveActor(req)
  } catch {
    actor = null
  }

  if (!actor) {
    return next(
      new MedusaError(
        MedusaError.Types.UNAUTHORIZED,
        "Sesi admin tidak valid. Silakan login ulang."
      )
    )
  }

  if (actor.role !== "superadmin") {
    return next(
      new MedusaError(
        MedusaError.Types.FORBIDDEN,
        "Akses ditolak: hanya superadmin yang boleh melakukan aksi ini."
      )
    )
  }

  next()
}
