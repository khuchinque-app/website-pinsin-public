import type {
  MedusaNextFunction,
  MedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  authenticate,
  configureStoreSearch,
  defineMiddlewares,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { ipKeyGenerator, rateLimit } from "express-rate-limit"
import { enforceAdminArea, requireSuperadmin } from "../lib/roles"

/* -------------------------------------------------------------------------- */
/* Open-source permission layer                                               */
/* -------------------------------------------------------------------------- */

/**
 * Routes that are superadmin-only for EVERY method.
 * `/admin/users/me` is explicitly allowed inside the guard (the dashboard needs
 * it to render the "current user" menu and our own role resolution uses the
 * auth context, not this route).
 */
const superadminOnlyMatchers = [
  "/admin/users*",
  "/admin/invites*",
  "/admin/api-keys*",
  "/admin/rbac*",
  "/admin/audit-trail*",
  "/admin/payment-instructions*",
  "/admin/business-profile*",
]

/**
 * Configuration resources plain admins may READ (the dashboard needs them to
 * fulfil orders) but never change.
 */
const superadminWriteMatchers = [
  "/admin/stores*",
  "/admin/regions*",
  "/admin/tax-regions*",
  "/admin/tax-rates*",
  "/admin/payment-providers*",
  "/admin/fulfillment-providers*",
  "/admin/fulfillment-sets*",
  "/admin/shipping-options*",
  "/admin/stock-locations*",
  "/admin/sales-channels*",
  "/admin/currencies*",
  "/admin/return-reasons*",
]

const WRITE_METHODS = ["POST", "PUT", "PATCH", "DELETE"] as const

/* -------------------------------------------------------------------------- */
/* Rate limits                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Brute-force protection for the admin login. The server is public and a
 * superadmin can change payment details, so guessing a password must be slow
 * and loud. Express in this app runs with `app.set("trust proxy", 1)`, so
 * `req.ip` is the client address forwarded by our own nginx.
 */
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  // A successful login resets the counter for that address.
  skipSuccessfulRequests: true,
  message: {
    type: "too_many_requests",
    message:
      "Terlalu banyak percobaan login. Mohon tunggu 15 menit lalu coba lagi.",
  },
})

/** Same protection for customer login/registration on the storefront. */
const customerAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    type: "too_many_requests",
    message:
      "Terlalu banyak percobaan. Mohon tunggu 15 menit lalu coba lagi.",
  },
})

/**
 * The admin assistant: 20 messages per minute per staff member. Keyed by the
 * authenticated user, not the IP, so one busy office does not starve another.
 */
const assistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const actorId = (req as MedusaRequest & { auth_context?: { actor_id?: string } })
      .auth_context?.actor_id
    // The helper normalises IPv6 addresses; a raw `req.ip` fallback makes
    // express-rate-limit refuse the key generator on startup.
    return actorId || ipKeyGenerator(req.ip ?? "")
  },
  message: {
    type: "too_many_requests",
    message: "Terlalu banyak pesan. Mohon tunggu satu menit.",
  },
})

/**
 * Public B2B lead form: 5 submissions per 10 minutes per IP. Whitelisted
 * business enquiries are not blocked by this; it stops form spam only.
 */
const b2bLeadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    type: "too_many_requests",
    message:
      "Terlalu banyak pengiriman formulir. Mohon tunggu 10 menit atau hubungi kami via WhatsApp.",
  },
})

/**
 * A blunt ceiling on admin writes so a stolen session cannot mass-delete the
 * catalogue in a loop. Generous for normal editing (two writes per second).
 */
const adminWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    type: "too_many_requests",
    message: "Terlalu banyak perubahan dalam satu menit. Mohon tunggu sebentar.",
  },
})

async function superadminOnly(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  // The dashboard calls this route for the logged-in user's own profile, so
  // every role must be allowed to read it. `req.path` inside a middleware
  // registered through defineMiddlewares can be relative to the mount point,
  // so check the original URL as well.
  const path = (req.originalUrl || req.url || "").split("?")[0]
  const isOwnProfile =
    req.method === "GET" &&
    (path === "/admin/users/me" ||
      path.endsWith("/users/me") ||
      req.path === "/admin/users/me" ||
      req.path === "/users/me")
  if (isOwnProfile) {
    return next()
  }
  return requireSuperadmin(req, res, next)
}

/* -------------------------------------------------------------------------- */
/* Minimum order quantity (MOQ) per box                                       */
/* -------------------------------------------------------------------------- */

async function readMoq(req: MedusaRequest, variantId: string): Promise<number> {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "variant",
    fields: ["id", "metadata", "product.title"],
    filters: { id: variantId },
  })
  const variant = data?.[0]
  const raw = variant?.metadata?.moq
  const moq = Number(raw)
  return Number.isFinite(moq) && moq > 1 ? moq : 1
}

async function enforceMoq(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  try {
    const cartId = req.params.id
    const lines: { variant_id: string; quantity: number; title?: string }[] = []

    if (req.path.endsWith("/line-items") && req.method === "POST") {
      const body = req.body as { variant_id?: string; quantity?: number }
      if (body?.variant_id) {
        lines.push({
          variant_id: body.variant_id,
          quantity: Number(body.quantity ?? 1),
        })
      }
    } else if (req.path.endsWith("/complete") && req.method === "POST") {
      const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
      const { data } = await query.graph({
        entity: "cart",
        fields: ["id", "items.variant_id", "items.quantity", "items.title"],
        filters: { id: cartId },
      })
      for (const item of data?.[0]?.items ?? []) {
        if (item?.variant_id) {
          lines.push({
            variant_id: item.variant_id,
            quantity: Number(item.quantity ?? 0),
            title: item.title ?? undefined,
          })
        }
      }
    }

    for (const line of lines) {
      const moq = await readMoq(req, line.variant_id)
      if (line.quantity < moq) {
        return next(
          new MedusaError(
            MedusaError.Types.INVALID_DATA,
            `Minimal pembelian ${line.title ? `"${line.title}"` : "produk ini"} adalah ${moq} box. Silakan tambah jumlahnya.`
          )
        )
      }
    }
  } catch (error) {
    // Do not block checkout because a lookup failed; log and continue.
    req.scope
      .resolve(ContainerRegistrationKeys.LOGGER)
      .warn(`MOQ validation skipped: ${(error as Error).message}`)
  }
  next()
}

/* -------------------------------------------------------------------------- */
/* Indonesian address fields                                                  */
/* -------------------------------------------------------------------------- */

const PHONE_PATTERN = /^(?:\+62|62|0)8[1-9][0-9]{6,11}$/

async function validateIndonesianAddress(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction
) {
  const address = (req.body as { shipping_address?: Record<string, unknown> })
    ?.shipping_address
  if (!address) {
    return next()
  }

  const problems: string[] = []
  if (!address.address_1) problems.push("alamat jalan")
  if (!address.city) problems.push("kota/kabupaten")
  if (!address.province) problems.push("provinsi")
  if (!address.postal_code) problems.push("kode pos")
  if (!address.phone) problems.push("nomor HP")

  const metadata = (address.metadata ?? {}) as Record<string, unknown>
  if (!metadata.kecamatan) problems.push("kecamatan")
  if (!metadata.kelurahan) problems.push("kelurahan")

  if (address.phone && !PHONE_PATTERN.test(String(address.phone).replace(/[\s-]/g, ""))) {
    problems.push("format nomor HP (+62…)")
  }

  if (address.country_code && String(address.country_code).toLowerCase() !== "id") {
    problems.push("negara (hanya Indonesia)")
  }

  if (problems.length) {
    return next(
      new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Alamat pengiriman belum lengkap: ${problems.join(", ")}.`
      )
    )
  }

  next()
}

export default defineMiddlewares({
  routes: [
    // Existing starter search middleware.
    {
      method: ["POST"],
      matcher: "/store/search",
      middlewares: [
        configureStoreSearch({
          allowed_indexes: {
            product: true,
          },
        }),
      ],
    },

    // --- permission layer ---------------------------------------------------
    ...superadminOnlyMatchers.map((matcher) => ({
      matcher,
      middlewares: [superadminOnly],
    })),
    ...superadminWriteMatchers.map((matcher) => ({
      matcher,
      method: [...WRITE_METHODS],
      middlewares: [requireSuperadmin],
    })),

    // --- role matrix for every /admin route --------------------------------
    {
      matcher: "/admin/*",
      middlewares: [enforceAdminArea],
    },

    // --- abuse protection ----------------------------------------------------
    {
      // A shrunk screenshot is still a few hundred KB of base64; the default
      // 100 KB JSON limit would reject every image attachment.
      matcher: "/admin/assistant/media",
      method: ["POST"],
      bodyParser: { sizeLimit: "9mb" },
    },
    {
      matcher: "/admin/assistant/chat",
      method: ["POST"],
      middlewares: [assistantLimiter],
    },
    {
      matcher: "/admin/assistant/media",
      method: ["POST"],
      middlewares: [assistantLimiter],
    },
    {
      matcher: "/auth/user/emailpass*",
      method: ["POST"],
      middlewares: [adminLoginLimiter],
    },
    {
      matcher: "/auth/customer/emailpass*",
      method: ["POST"],
      middlewares: [customerAuthLimiter],
    },
    {
      matcher: "/admin/*",
      method: [...WRITE_METHODS],
      middlewares: [adminWriteLimiter],
    },

    // --- customer-only routes ----------------------------------------------
    {
      matcher: "/store/wishlist*",
      middlewares: [authenticate("customer", ["session", "bearer"])],
    },
    {
      matcher: "/store/b2b-leads",
      method: ["POST"],
      middlewares: [b2bLeadLimiter],
    },

    // --- commerce rules ----------------------------------------------------
    {
      matcher: "/store/carts/:id/line-items",
      method: ["POST"],
      middlewares: [enforceMoq],
    },
    {
      matcher: "/store/carts/:id/complete",
      method: ["POST"],
      middlewares: [enforceMoq],
    },
    {
      matcher: "/store/carts/:id",
      method: ["POST"],
      middlewares: [validateIndonesianAddress],
    },
  ],
})
