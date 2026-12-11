#!/usr/bin/env node
/**
 * Catalog sync test: fails when a custom admin screen exists on disk but the
 * assistant catalog does not know it (or points at a screen that does not
 * exist).
 *
 *   node tests/assistant-routes-test.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const ROOT = new URL("..", import.meta.url).pathname
const ROUTES_DIR = join(ROOT, "apps/backend/src/admin/routes")
const CATALOG = join(ROOT, "apps/backend/src/assistant/catalog.ts")

function customScreenPaths(dir, prefix = "") {
  const found = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      if (entry.startsWith("[")) continue
      found.push(...customScreenPaths(full, `${prefix}${entry}/`))
    } else if (entry === "page.tsx") {
      found.push(`/app/${prefix}`.replace(/\/$/, ""))
    }
  }
  return found
}

const screens = customScreenPaths(ROUTES_DIR)
const catalogSource = readFileSync(CATALOG, "utf8")
const catalogPaths = [...catalogSource.matchAll(/path:\s*"(\/app[^"]*)"/g)].map(
  (match) => match[1]
)

/** Core Medusa admin screens (from @medusajs/dashboard), not in src/admin. */
const CORE_SCREENS = [
  "/app/orders",
  "/app/products",
  "/app/categories",
  "/app/collections",
  "/app/inventory",
  "/app/price-lists",
  "/app/promotions",
  "/app/campaigns",
  "/app/customers",
  "/app/customer-groups",
  "/app/reservations",
  "/app/profile",
  "/app/settings/users",
  "/app/settings/store",
  "/app/settings/regions",
  "/app/settings/locations",
  "/app/settings/sales-channels",
  "/app/settings/return-reasons",
  "/app/settings/tax-regions",
]

const missing = screens.filter((screen) => !catalogPaths.includes(screen))
const broken = catalogPaths.filter(
  (path) => path !== "/app" && !screens.includes(path) && !CORE_SCREENS.includes(path)
)

let failed = 0
if (missing.length) {
  failed += 1
  console.error(`FAIL admin screens missing from the assistant catalog: ${missing.join(", ")}`)
}
if (broken.length) {
  failed += 1
  console.error(`FAIL assistant catalog points at unknown screens: ${broken.join(", ")}`)
}

console.log(`checked ${screens.length} custom screens against ${catalogPaths.length} catalog paths`)
process.exit(failed ? 1 : 0)
