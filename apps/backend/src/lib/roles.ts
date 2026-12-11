import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import {
  ROLES,
  areaForAdminPath,
  can,
  normalizeRole as normalizePermissionRole,
  type Role,
} from "./permissions"

/**
 * Open-source permission layer (Medusa RBAC is Enterprise-only, so we do not use it).
 *
 * The role lives on the admin user itself, in `user.metadata.role`. The full
 * matrix (superadmin, admin, editor_konten, staf_pesanan, viewer) is in
 * src/lib/permissions.ts — one file, used by the middleware, the assistant and
 * the Anggota & Peran screen. Roles are enforced by the API middleware, never
 * by hiding UI. See docs/ROLES.md.
 */
export const ADMIN_ROLES = ROLES
export type AdminRole = Role

export type Actor = {
  id: string | null
  email: string | null
  role: Role
}

export function normalizeRole(value: unknown): Role {
  return normalizePermissionRole(value)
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

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

/**
 * Enforces the permission matrix for every /admin route that maps to an area.
 * Routes that map to no area (auth, uploads, the assistant itself) are left to
 * Medusa's own authentication.
 */
export async function enforceAdminArea(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  const path = (req.originalUrl || req.url || "").split("?")[0]
  // Every role may read its own profile: the dashboard needs it to render.
  if (req.method === "GET" && /\/users\/me\/?$/.test(path)) {
    return next()
  }
  const area = areaForAdminPath(path)
  if (!area) {
    return next()
  }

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

  const write = WRITE_METHODS.has(req.method.toUpperCase())
  if (!can(actor.role, area, write)) {
    return next(
      new MedusaError(
        MedusaError.Types.FORBIDDEN,
        `Akses ditolak: peran Anda tidak boleh ${write ? "mengubah" : "melihat"} bagian ini.`
      )
    )
  }

  next()
}
