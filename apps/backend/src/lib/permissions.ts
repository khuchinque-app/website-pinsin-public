/**
 * Single source of truth for staff roles and what each role may do.
 *
 * Medusa's RBAC is Enterprise-only, so roles live on `user.metadata.role` and
 * are enforced here, server-side, by the API middleware. The admin UI only
 * reflects this matrix; it never decides access on its own.
 *
 * Areas:
 *   content  — banners, pages, media, theme, menus, highlights
 *   catalog  — products, categories, collections, inventory, prices, promos
 *   orders   — orders, fulfillment, returns, customers
 *   settings — store, regions, users, sales channels, locations, API keys
 *   audit    — the audit trail screen
 */
export const ROLES = [
  "superadmin",
  "admin",
  "editor_konten",
  "staf_pesanan",
  "viewer",
] as const

export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
  editor_konten: "Editor Konten",
  staf_pesanan: "Staf Pesanan",
  viewer: "Viewer",
}

export type Area = "content" | "catalog" | "orders" | "settings" | "audit"

export type Permission = {
  read: Area[]
  write: Area[]
}

export const PERMISSIONS: Record<Role, Permission> = {
  superadmin: {
    read: ["content", "catalog", "orders", "settings", "audit"],
    write: ["content", "catalog", "orders", "settings", "audit"],
  },
  admin: {
    read: ["content", "catalog", "orders", "settings", "audit"],
    write: ["content", "catalog", "orders"],
  },
  editor_konten: {
    read: ["content", "catalog"],
    write: ["content"],
  },
  staf_pesanan: {
    read: ["orders", "catalog"],
    write: ["orders"],
  },
  viewer: {
    read: ["content", "catalog", "orders"],
    write: [],
  },
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value)
}

/** Unknown or missing roles fall back to the least privileged staff role. */
export function normalizeRole(value: unknown): Role {
  return isRole(value) ? value : "viewer"
}

export function can(role: Role, area: Area, write = false): boolean {
  const permission = PERMISSIONS[role]
  if (!permission) {
    return false
  }
  return (write ? permission.write : permission.read).includes(area)
}

/**
 * Maps an admin API path to the area that guards it. Used by the middleware so
 * every /admin route — including the ones added later — is covered.
 */
export function areaForAdminPath(path: string): Area | null {
  const clean = path.split("?")[0].replace(/^\/admin\/?/, "")

  if (clean.startsWith("users") || clean.startsWith("invites") || clean.startsWith("api-keys")) {
    return "settings"
  }
  if (clean.startsWith("rbac") || clean.startsWith("audit-trail")) {
    return "audit"
  }
  if (clean.startsWith("business-profile")) {
    return "settings"
  }
  if (clean.startsWith("b2b-leads")) {
    return "orders"
  }
  if (clean.startsWith("site")) {
    return "content"
  }
  if (clean.startsWith("assistant")) {
    return null
  }
  if (
    clean.startsWith("stores") ||
    clean.startsWith("regions") ||
    clean.startsWith("tax-regions") ||
    clean.startsWith("tax-rates") ||
    clean.startsWith("payment-providers") ||
    clean.startsWith("fulfillment-providers") ||
    clean.startsWith("fulfillment-sets") ||
    clean.startsWith("shipping-options") ||
    clean.startsWith("stock-locations") ||
    clean.startsWith("sales-channels") ||
    clean.startsWith("currencies") ||
    clean.startsWith("return-reasons") ||
    clean.startsWith("store-status") ||
    clean.startsWith("payment-instructions")
  ) {
    return "settings"
  }
  if (
    clean.startsWith("orders") ||
    clean.startsWith("draft-orders") ||
    clean.startsWith("claims") ||
    clean.startsWith("returns") ||
    clean.startsWith("exchanges") ||
    clean.startsWith("customers") ||
    clean.startsWith("customer-groups") ||
    clean.startsWith("reservations")
  ) {
    return "orders"
  }
  if (
    clean.startsWith("products") ||
    clean.startsWith("product-") ||
    clean.startsWith("categories") ||
    clean.startsWith("collections") ||
    clean.startsWith("inventory") ||
    clean.startsWith("price-lists") ||
    clean.startsWith("promotions") ||
    clean.startsWith("campaigns") ||
    clean.startsWith("brands") ||
    clean.startsWith("product-highlights")
  ) {
    return "catalog"
  }
  if (
    clean.startsWith("theme") ||
    clean.startsWith("media") ||
    clean.startsWith("pages") ||
    clean.startsWith("menu-items") ||
    clean.startsWith("storefront-content") ||
    clean.startsWith("dashboard")
  ) {
    return "content"
  }
  return null
}
