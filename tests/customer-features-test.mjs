#!/usr/bin/env node
/**
 * Proves the storefront-content, brand and wishlist endpoints used by the new
 * PINSIN static frontend, including customer authentication.
 *
 *   PUBLISHABLE_KEY=pk_... node tests/customer-features-test.mjs
 */
const BASE = process.env.MEDUSA_BACKEND_URL || "http://127.0.0.1:9000"
const KEY = process.env.PUBLISHABLE_KEY
if (!KEY) {
  console.error("PUBLISHABLE_KEY is required")
  process.exit(1)
}

const results = []
const check = (label, ok, extra = "") => {
  results.push(ok)
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? " — " + extra : ""}`)
}

async function api(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "x-publishable-api-key": KEY,
      "content-type": "application/json",
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

async function main() {
  const content = await api("/store/storefront-content")
  const payload = content.body || {}
  check("GET /store/storefront-content", content.status === 200)
  check(
    "hero slides returned",
    Array.isArray(payload.hero_slides) && payload.hero_slides.length > 0,
    `${(payload.hero_slides || []).length} slides`
  )
  check("promo settings returned", Boolean(payload.promo && payload.promo.title))
  check(
    "trust items returned",
    Array.isArray(payload.trust_items) && payload.trust_items.length > 0
  )

  const brands = await api("/store/brands")
  check(
    "GET /store/brands",
    brands.status === 200 && (brands.body.brands || []).length > 0,
    `${(brands.body?.brands || []).length} brands`
  )

  const products = await api("/store/products?limit=1")
  const product = (products.body.products || [])[0]
  check("catalog reachable", Boolean(product), product ? product.title : "no products")
  if (!product) throw new Error("no seeded product, run scripts/seed.mjs first")

  const email = `wishlist.test.${Date.now()}@pinsin.test`
  const password = "TestPassword123!"
  const registered = await api("/auth/customer/emailpass/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
  check("customer register", registered.status === 200, `HTTP ${registered.status}`)
  const registrationToken = registered.body?.token

  const profile = await api("/store/customers", {
    method: "POST",
    token: registrationToken,
    body: JSON.stringify({ email, first_name: "Uji", last_name: "Wishlist" }),
  })
  check("customer profile created", profile.status === 200, `HTTP ${profile.status}`)

  const login = await api("/auth/customer/emailpass", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })
  const token = login.body?.token
  check("customer token received", Boolean(token))

  const me = await api("/store/customers/me", { token })
  check("GET /store/customers/me", me.status === 200 && Boolean(me.body?.customer?.id))

  const unauthorized = await api("/store/wishlist")
  check("wishlist rejects anonymous", unauthorized.status === 401, `HTTP ${unauthorized.status}`)

  const created = await api("/store/wishlist", {
    method: "POST",
    token,
    body: JSON.stringify({ product_id: product.id, variant_id: product.variants?.[0]?.id }),
  })
  check(
    "POST /store/wishlist",
    created.status === 201 && created.body?.existed === false,
    `HTTP ${created.status}`
  )

  const again = await api("/store/wishlist", {
    method: "POST",
    token,
    body: JSON.stringify({ product_id: product.id }),
  })
  check(
    "adding the same product twice does not duplicate",
    again.status === 200 && again.body?.existed === true
  )

  const list = await api("/store/wishlist", { token })
  check(
    "GET /store/wishlist",
    list.status === 200 && (list.body.wishlist || []).length === 1,
    `${(list.body?.wishlist || []).length} item(s)`
  )
  check(
    "wishlist item includes product",
    Boolean(list.body?.wishlist?.[0]?.product?.title)
  )

  const itemId = list.body?.wishlist?.[0]?.id
  const removed = await api(`/store/wishlist/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
    token,
  })
  check("DELETE /store/wishlist/:id", removed.status === 200, `HTTP ${removed.status}`)

  const empty = await api("/store/wishlist", { token })
  check("wishlist empty after removal", (empty.body?.wishlist || []).length === 0)

  const failed = results.filter((ok) => !ok).length
  console.log(`\n${results.length - failed}/${results.length} checks passed`)
  if (failed) process.exit(1)
}

main().catch((error) => {
  console.error("CUSTOMER FEATURE TEST FAILED:", error.message)
  process.exit(1)
})
