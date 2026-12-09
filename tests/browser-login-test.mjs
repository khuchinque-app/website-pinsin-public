#!/usr/bin/env node
/**
 * Headless browser proof that both admin accounts can log in through the
 * production dashboard bundle.
 *
 *   set -a; . /home/khuchinque/pinsin-credentials.txt; set +a
 *   node tests/browser-login-test.mjs
 *
 * Credentials come from the environment only. Nothing is printed but the
 * email address and the result.
 */
import { chromium } from "playwright-core"

const BASE = process.env.MEDUSA_BACKEND_URL || "http://localhost:9000"
const CHROME =
  process.env.CHROME_PATH || "/home/khuchinque/.local/bin/chromium"

const accounts = [
  {
    label: "superadmin",
    email: process.env.SUPERADMIN_EMAIL || "",
    password: process.env.SUPERADMIN_PASSWORD || "",
  },
  {
    label: "admin",
    email: process.env.ADMIN_EMAIL || "",
    password: process.env.ADMIN_PASSWORD || "",
  },
].filter((account) => account.email && account.password)

if (!accounts.length) {
  console.error("Missing credentials. Source /home/khuchinque/pinsin-credentials.txt first.")
  process.exit(2)
}

const results = []
const check = (label, ok, detail = "") => {
  results.push({ label, ok, detail })
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` (${detail})` : ""}`)
}

async function login(account) {
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  })
  const context = await browser.newContext()
  const page = await context.newPage()
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  try {
    await page.goto(`${BASE}/app/login`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    })

    let formVisible = true
    try {
      await page.waitForSelector('input[type="password"]', { timeout: 30000 })
    } catch {
      formVisible = false
      console.log("  page body:", (await page.locator("body").innerText()).slice(0, 400))
    }
    const body = await page.locator("body").innerText()
    check(
      `${account.label}: login page shows a password field`,
      formVisible && (await page.locator('input[type="password"]').count()) === 1
    )
    check(
      `${account.label}: no "Register an auth provider" text`,
      !/Register an auth provider/i.test(body)
    )

    if (!formVisible) throw new Error("login form did not render")

    // Medusa's login form is two-step for some builds ("Continue with Email"),
    // so drive it the way a person would: email, submit, password, submit.
    await page.locator('input[name="email"]').first().fill(account.email)
    await page.locator('button[type="submit"]').first().click()
    await page.waitForTimeout(800)
    const passwordField = page.locator('input[name="password"]').first()
    await passwordField.waitFor({ state: "visible", timeout: 15000 })
    await passwordField.fill(account.password)
    await page.locator('button[type="submit"]').first().click()

    // The dashboard replaces /app/login with the order list once the session
    // cookie is accepted.
    await page.waitForURL((url) => !url.pathname.startsWith("/app/login"), {
      timeout: 30000,
    })
    check(`${account.label}: redirected after login`, true, page.url())

    await page.waitForTimeout(2500)
    const text = await page.locator("body").innerText()
    check(
      `${account.label}: dashboard rendered`,
      text.length > 50 && !/Register an auth provider/i.test(text),
      `${text.split("\n").filter(Boolean).slice(0, 1).join("")}`
    )

    // A page that needs an authenticated session: settings -> profile.
    const me = await page.evaluate(async () => {
      const response = await fetch("/admin/users/me", { credentials: "include" })
      return response.status
    })
    check(`${account.label}: session cookie works on /admin/users/me`, me === 200, `HTTP ${me}`)
  } catch (error) {
    check(`${account.label}: browser flow completed`, false, error.message)
  } finally {
    if (errors.length) console.log(`  page errors: ${errors.slice(0, 2).join(" | ")}`)
    await browser.close()
  }
}

for (const account of accounts) {
  await login(account)
}

const failed = results.filter((result) => !result.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
if (failed.length) process.exit(1)
