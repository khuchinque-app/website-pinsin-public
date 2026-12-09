#!/usr/bin/env node
/**
 * Proves the open-source SUPERADMIN/ADMIN layer on the running backend:
 *   - a plain admin gets 403 on users / invites / API keys / RBAC /
 *     payment details, and on writes to store configuration
 *   - a superadmin gets 200 on the same routes
 *   - the last superadmin cannot be demoted
 *   - anonymous callers are rejected before any of that
 *
 * Credentials come ONLY from the environment. Nothing is hard-coded and no
 * password is ever printed.
 *
 *   set -a; . /home/khuchinque/pinsin-credentials.txt; set +a
 *   node tests/role-access-test.mjs
 *
 * Optional: MEDUSA_BACKEND_URL (default http://127.0.0.1:9000).
 */
const BASE = process.env.MEDUSA_BACKEND_URL || "http://127.0.0.1:9000"

const superEmail =
  process.env.SUPERADMIN_EMAIL || process.env.ADMIN_EMAIL || ""
const superPassword =
  process.env.SUPERADMIN_PASSWORD || process.env.ADMIN_PASSWORD || ""
const adminEmail = process.env.ADMIN_EMAIL || process.env.STAFF_EMAIL || ""
const adminPassword =
  process.env.ADMIN_PASSWORD || process.env.STAFF_PASSWORD || ""

if (!superEmail || !superPassword || !adminEmail || !adminPassword) {
  console.error(
    "Missing credentials. Set SUPERADMIN_EMAIL, SUPERADMIN_PASSWORD, " +
      "ADMIN_EMAIL and ADMIN_PASSWORD (see /home/khuchinque/pinsin-credentials.txt)."
  )
  process.exit(2)
}

if (superEmail === adminEmail) {
  console.error(
    "SUPERADMIN_EMAIL and ADMIN_EMAIL are the same account: the admin checks " +
      "would pass for the wrong reason. Use two accounts."
  )
  process.exit(2)
}

async function token(email, password) {
  const response = await fetch(`${BASE}/auth/user/emailpass`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(`login failed for ${email}: HTTP ${response.status}`)
  }
  return body.token
}

async function call(path, jwt, options = {}) {
  const headers = { "content-type": "application/json" }
  if (jwt) {
    headers.authorization = `Bearer ${jwt}`
  }
  const response = await fetch(`${BASE}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const text = await response.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = { raw: text.slice(0, 200) }
  }
  return { status: response.status, body }
}

const results = []

function check(label, actual, expected) {
  const ok = actual === expected
  results.push({ label, actual, expected, ok })
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${actual} (expected ${expected})`)
}

async function main() {
  const superToken = await token(superEmail, superPassword)
  const adminToken = await token(adminEmail, adminPassword)

  // --- anonymous ----------------------------------------------------------
  check("anonymous GET /admin/users", (await call("/admin/users", null)).status, 401)
  check(
    "anonymous GET /admin/payment-instructions",
    (await call("/admin/payment-instructions", null)).status,
    401
  )

  // --- plain admin is refused --------------------------------------------
  check("admin GET /admin/users", (await call("/admin/users", adminToken)).status, 403)
  check("admin GET /admin/invites", (await call("/admin/invites", adminToken)).status, 403)
  check("admin GET /admin/api-keys", (await call("/admin/api-keys", adminToken)).status, 403)
  check(
    "admin GET /admin/payment-instructions",
    (await call("/admin/payment-instructions", adminToken)).status,
    403
  )
  check("admin GET /admin/rbac/users", (await call("/admin/rbac/users", adminToken)).status, 403)
  check(
    "admin GET /admin/audit-trail",
    (await call("/admin/audit-trail", adminToken)).status,
    403
  )
  check(
    "admin POST /admin/regions (write config)",
    (
      await call("/admin/regions", adminToken, {
        method: "POST",
        body: { name: "Tes Ditolak", currency_code: "idr", countries: ["id"] },
      })
    ).status,
    403
  )
  check(
    "admin POST /admin/payment-instructions",
    (
      await call("/admin/payment-instructions", adminToken, {
        method: "POST",
        body: { bank_name: "Bank Percobaan" },
      })
    ).status,
    403
  )

  // --- plain admin is allowed to run the shop -----------------------------
  check("admin GET /admin/products (allowed)", (await call("/admin/products", adminToken)).status, 200)
  check("admin GET /admin/orders (allowed)", (await call("/admin/orders", adminToken)).status, 200)

  // --- superadmin is allowed ---------------------------------------------
  check("superadmin GET /admin/users", (await call("/admin/users", superToken)).status, 200)
  check(
    "superadmin GET /admin/payment-instructions",
    (await call("/admin/payment-instructions", superToken)).status,
    200
  )

  const users = await call("/admin/rbac/users", superToken)
  check("superadmin GET /admin/rbac/users", users.status, 200)

  // --- lockout protection -------------------------------------------------
  const superadmin = (users.body?.users || []).find((user) => user.role === "superadmin")
  if (superadmin) {
    const demote = await call(`/admin/rbac/users/${superadmin.id}/role`, superToken, {
      method: "POST",
      body: { role: "admin" },
    })
    check("demoting the last superadmin is refused", demote.status, 400)
  } else {
    check("at least one superadmin exists", 0, 1)
  }

  const failed = results.filter((result) => !result.ok)
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length) {
    console.log("FAILED:")
    for (const failure of failed) {
      console.log(` - ${failure.label}: got ${failure.actual}, wanted ${failure.expected}`)
    }
    process.exit(1)
  }
}

main().catch((error) => {
  console.error("ROLE TEST FAILED:", error.message)
  process.exit(1)
})
