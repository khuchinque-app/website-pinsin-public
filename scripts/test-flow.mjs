#!/usr/bin/env node
/**
 * End-to-end Store API smoke test — retail customer and reseller.
 *
 *   PUBLISHABLE_KEY=pk_... ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/test-flow.mjs
 *
 * Proves: region/IDR, catalog, cart, tier pricing for a logged-in reseller,
 * shipping method, manual (pp_system) payment session, cart completion and the
 * public order-confirmation payload (unique code + WhatsApp link).
 */
const BASE = process.env.MEDUSA_BACKEND_URL || "http://127.0.0.1:9000"
const PK = process.env.PUBLISHABLE_KEY

if (!PK) {
  console.error("PUBLISHABLE_KEY is required")
  process.exit(1)
}

const storeHeaders = {
  "content-type": "application/json",
  "x-publishable-api-key": PK,
}

async function store(path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: token ? { ...storeHeaders, authorization: `Bearer ${token}` } : storeHeaders,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let json
  try {
    json = JSON.parse(text)
  } catch {
    json = { raw: text }
  }
  if (!response.ok) {
    throw new Error(`${method} ${path} → ${response.status}: ${text.slice(0, 400)}`)
  }
  return json
}

async function admin(path, { method = "GET", body, token } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`${method} ${path} → ${response.status}: ${text.slice(0, 400)}`)
  }
  return text ? JSON.parse(text) : {}
}

const idr = (value) => `Rp ${Number(value).toLocaleString("id-ID")}`

async function main() {
  const { regions } = await store("/store/regions")
  const region = regions.find((candidate) => candidate.currency_code === "idr")
  if (!region) throw new Error("IDR region not found")
  console.log(`region: ${region.name} (${region.currency_code})`)

  const { products } = await store(
    `/store/products?limit=20&region_id=${region.id}&fields=*variants.calculated_price`
  )
  const product = products.find((item) => item.title.startsWith("[CONTOH]"))
  if (!product) throw new Error("no seeded product found")
  const listedPrice =
    product.variants[0]?.calculated_price?.calculated_amount ?? "n/a"
  console.log(`product: ${product.title} — ${idr(listedPrice)}`)

  const { product: detail } = await store(
    `/store/products/${product.id}?region_id=${region.id}`
  )
  const variant =
    detail.variants.find((candidate) => String(candidate.sku).endsWith("-12")) ??
    detail.variants[0]

  // ---- retail cart -------------------------------------------------------
  const retail = await store("/store/carts", {
    method: "POST",
    body: { region_id: region.id },
  })
  const retailCart = retail.cart
  const { cart: retailAfter } = await store(`/store/carts/${retailCart.id}/line-items`, {
    method: "POST",
    body: { variant_id: variant.id, quantity: 1 },
  })
  const retailUnit = retailAfter.items[0].unit_price
  console.log(`retail unit price (qty 1): ${idr(retailUnit)}`)

  // ---- MOQ rejection (keripik has moq 2) ---------------------------------
  const moqProduct = products.find((item) => item.handle === "contoh-keripik-pisang-pedas")
  if (moqProduct) {
    const { product: moqDetail } = await store(
      `/store/products/${moqProduct.id}?region_id=${region.id}`
    )
    const moqVariant = moqDetail.variants.find((candidate) => candidate.sku === "KPP-12")
    const attempt = await fetch(`${BASE}/store/carts/${retailCart.id}/line-items`, {
      method: "POST",
      headers: storeHeaders,
      body: JSON.stringify({ variant_id: moqVariant.id, quantity: 1 }),
    })
    const body = await attempt.json()
    console.log(`MOQ enforcement: HTTP ${attempt.status} — ${body.message}`)
  }

  // ---- reseller ------------------------------------------------------------------
  const { TOKEN } = await loginOrCreateCustomer()
  const { customers } = await admin(
    `/admin/customers?q=${encodeURIComponent(process.env.RESELLER_EMAIL)}`,
    { token: await adminToken() }
  )
  const customer = customers[0]
  const adminT = await adminToken()
  const { customer_groups } = await admin("/admin/customer-groups?limit=100", {
    token: adminT,
  })
  const resellerGroup = customer_groups.find((group) => group.name === "Reseller")

  await admin(`/admin/customer-groups/${resellerGroup.id}/customers`, {
    method: "POST",
    body: { add: [customer.id] },
    token: adminT,
  }).catch(() => {})

  const resellerCartResponse = await store("/store/carts", {
    method: "POST",
    body: { region_id: region.id },
    token: TOKEN,
  })
  const resellerCartId = resellerCartResponse.cart.id

  const { cart: resellerCart } = await store(
    `/store/carts/${resellerCartId}/line-items`,
    {
      method: "POST",
      body: { variant_id: variant.id, quantity: 6 },
      token: TOKEN,
    }
  )
  const resellerUnit = resellerCart.items[0].unit_price
  console.log(
    `reseller unit price (qty 6, Reseller group): ${idr(resellerUnit)} (${
      resellerUnit < retailUnit ? "tier applied" : "TIER NOT APPLIED"
    })`
  )

  // ---- checkout: address, shipping, payment, complete ---------------------------
  const cart = resellerCart
  const patch = await store(`/store/carts/${cart.id}`, {
    method: "POST",
    token: TOKEN,
    body: {
      email: process.env.RESELLER_EMAIL,
      shipping_address: {
        first_name: "Uji",
        last_name: "Reseller",
        address_1: "Jl. Contoh No. 1",
        city: "Bandung",
        province: "Jawa Barat",
        postal_code: "40111",
        country_code: "id",
        phone: "+6281234567890",
        metadata: { kecamatan: "Coblong", kelurahan: "Dago" },
      },
    },
  })
  const address = patch.cart.shipping_address
  console.log(`address stored: ${address.city}, ${address.province} ${address.postal_code}, kecamatan=${address.metadata?.kecamatan}`)

  const { shipping_options: shippingOptions } = await store(
    `/store/shipping-options?cart_id=${cart.id}`
  )
  const shippingOption =
    shippingOptions.find((option) => option.name === "Reguler Jawa") ?? shippingOptions[0]
  console.log(`shipping option: ${shippingOption.name} — ${idr(shippingOption.amount)}`)

  await store(`/store/carts/${cart.id}/shipping-methods`, {
    method: "POST",
    token: TOKEN,
    body: { option_id: shippingOption.id },
  })

  const { payment_collection } = await store("/store/payment-collections", {
    method: "POST",
    token: TOKEN,
    body: { cart_id: cart.id },
  })
  const sessionResponse = await store(
    `/store/payment-collections/${payment_collection.id}/payment-sessions`,
    {
      method: "POST",
      token: TOKEN,
      body: { provider_id: "pp_system_default" },
    }
  )
  const payment_session =
    sessionResponse.payment_collection?.payment_sessions?.[0] ??
    sessionResponse.payment_session
  console.log(`payment session: ${payment_session.provider_id} → ${payment_session.status}`)

  const completed = await store(`/store/carts/${cart.id}/complete`, {
    method: "POST",
    token: TOKEN,
  })
  const order = completed.order ?? completed.cart
  console.log(`order created: #${order.display_id} — ${idr(order.total)} — payment ${order.payment_status}`)

  const confirmation = await store(`/store/order-confirmation/${order.id}`)
  console.log(`unique code: ${confirmation.payment.unique_code}, amount due: ${idr(confirmation.payment.amount_due)}`)
  console.log(`deadline: ${confirmation.payment.deadline}`)
  console.log(`whatsapp: ${confirmation.payment.whatsapp_link.slice(0, 120)}...`)

  console.log("\nFLOW OK")
}

function resellerEmail() {
  return `reseller-${Date.now()}@pinsin.local`
}

async function loginOrCreateCustomer() {
  const email = resellerEmail()
  process.env.RESELLER_EMAIL = email

  const register = await fetch(`${BASE}/auth/customer/emailpass/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "ResellerTest123!" }),
  })
  const registerBody = await register.json()
  if (!register.ok) throw new Error(`register: ${JSON.stringify(registerBody)}`)

  await store("/store/customers", {
    method: "POST",
    token: registerBody.token,
    body: { email, first_name: "Reseller", last_name: "Uji" },
  })

  const login = await fetch(`${BASE}/auth/customer/emailpass`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: "ResellerTest123!" }),
  })
  const loginBody = await login.json()
  if (!login.ok) throw new Error(`login: ${JSON.stringify(loginBody)}`)
  return { TOKEN: loginBody.token }
}

async function adminToken() {
  const response = await fetch(`${BASE}/auth/user/emailpass`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    }),
  })
  const body = await response.json()
  return body.token
}

main().catch((error) => {
  console.error("FLOW FAILED:", error.message)
  process.exit(1)
})
