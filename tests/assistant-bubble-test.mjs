#!/usr/bin/env node
/**
 * Headless proof for the admin assistant bubble.
 *
 *   set -a; . /home/khuchinque/.config/pinsin/qa-test.env; set +a
 *   node tests/assistant-bubble-test.mjs
 *
 * Credentials come from the environment only.
 */
import { chromium } from "playwright-core"

const BASE = process.env.ASSISTANT_TEST_BASE || "https://admin.pinsin.io"
const CHROME = process.env.CHROME_PATH || "/home/khuchinque/.local/bin/chromium"
const EMAIL = process.env.TEST_ADMIN_EMAIL
const PASSWORD = process.env.TEST_ADMIN_PASSWORD

if (!EMAIL || !PASSWORD) {
  console.error("TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD are required")
  process.exit(2)
}

const results = []
const record = (name, ok, detail = "") => {
  results.push({ name, ok, detail })
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`)
}

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] })
const context = await browser.newContext()
const page = await context.newPage()
const consoleErrors = []
page.on("pageerror", (error) => consoleErrors.push(error.message))

async function login() {
  await page.goto(`${BASE}/app/login`, { waitUntil: "networkidle", timeout: 60000 })
  await page.fill('input[name="email"], input[type="email"]', EMAIL)
  await page.click("button[type=submit]")
  await page.fill('input[name="password"], input[type="password"]', PASSWORD)
  await page.click("button[type=submit]")
  await page.waitForURL(/\/app(\/|$)/, { timeout: 60000 })
  await page.waitForTimeout(2500)
}

try {
  // 1. unauthenticated: no bubble
  await page.goto(`${BASE}/app/login`, { waitUntil: "networkidle", timeout: 60000 })
  await page.waitForTimeout(1500)
  const bubbleOnLogin = await page.locator("#pinsin-assistant-button").count()
  record("no bubble on the login page", bubbleOnLogin === 0)

  await login()

  // 2. bubble on dashboard / products / settings/users
  for (const path of ["/app", "/app/products", "/app/settings/users"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60000 })
    await page.waitForTimeout(2000)
    const count = await page.locator("#pinsin-assistant-button").count()
    record(`bubble present on ${path}`, count === 1, `found ${count}`)
  }

  // 3. the example sentence lands on Media with the category preselected
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle", timeout: 60000 })
  await page.waitForTimeout(2000)
  await page.click("#pinsin-assistant-button")
  await page.fill(
    "#pinsin-assistant-input",
    "buka menu untuk upload gambar di https://www.pinsin.io/products.html?kategori=Kue%20Kering"
  )
  await page.click("#pinsin-assistant-send")
  await page.waitForURL(/\/app\/media/, { timeout: 45000 })
  await page.waitForTimeout(2500)
  const url = page.url()
  const categoryText = (await page.textContent("body")) || ""
  record(
    "example sentence opens Media / Foto",
    url.includes("/app/media") && url.includes("kategori=Kue%20Kering"),
    url.replace(BASE, "")
  )
  record("category is shown on the media screen", categoryText.includes("Kue Kering"))

  // 4. product URL resolves to the product detail screen
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle", timeout: 60000 })
  await page.waitForTimeout(1500)
  await page.click("#pinsin-assistant-button")
  await page.fill(
    "#pinsin-assistant-input",
    "buka https://pinsin.io/product.html?handle=contoh-nastar-premium"
  )
  await page.click("#pinsin-assistant-send")
  await page.waitForURL(/\/app\/products\/(prod_|product_)/, { timeout: 45000 })
  record("product URL opens the product detail screen", true, page.url().replace(BASE, ""))

  // 5. page.html slug opens the page editor
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle", timeout: 60000 })
  await page.waitForTimeout(1500)
  await page.click("#pinsin-assistant-button")
  await page.fill("#pinsin-assistant-input", "buka halaman page.html?slug=tentang-kami")
  await page.click("#pinsin-assistant-send")
  await page.waitForURL(/\/app\/halaman/, { timeout: 45000 })
  record("page.html opens the Halaman screen", true, page.url().replace(BASE, ""))

  // 6. online indicator is shown in the header
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle", timeout: 60000 })
  await page.waitForTimeout(2000)
  await page.click("#pinsin-assistant-button")
  await page.waitForTimeout(2500)
  const dotClass = await page.getAttribute("#pinsin-assistant-dot", "class")
  const statusText = await page.textContent("#pinsin-assistant-status")
  record(
    "online indicator is rendered",
    dotClass === "online" || dotClass === "offline",
    `${dotClass} / ${statusText}`
  )

  // 7. a change must ask for permission: the card appears, "Tolak" changes nothing
  await page.fill("#pinsin-assistant-input", "tolong tutup toko karena lebaran")
  await page.click("#pinsin-assistant-send")
  await page.waitForSelector(".pinsin-confirm", { timeout: 45000 })
  const cardText = await page.textContent(".pinsin-confirm")
  record("a change shows a confirmation card", /Setujui/.test(cardText || ""))
  await page.click(".pinsin-decline")
  await page.waitForTimeout(800)
  const cardsLeft = await page.locator(".pinsin-confirm").count()
  record("declining removes the card", cardsLeft === 0)

  // 8. attach a screenshot, get an answer, see it after a reload, then clear
  const imagePath = process.env.ASSISTANT_TEST_IMAGE || "apps/backend/static/1796790500164-contoh-seluruhweb.jpg"
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle", timeout: 60000 })
  await page.waitForTimeout(2000)
  await page.click("#pinsin-assistant-button")
  await page.setInputFiles("#pinsin-assistant-file", imagePath)
  await page.waitForTimeout(500)
  record(
    "attached image shows a preview",
    await page.isVisible("#pinsin-assistant-attach-preview")
  )
  await page.fill("#pinsin-assistant-input", "Halaman apa ini dan apa yang bisa saya perbaiki?")
  await page.click("#pinsin-assistant-send")
  await page.waitForSelector(".pinsin-msg.user img", { timeout: 30000 })
  await page.waitForFunction(
    () => {
      const bots = document.querySelectorAll(".pinsin-msg.bot")
      const last = bots[bots.length - 1]
      return last && last.textContent.trim().length > 20 && !last.textContent.includes("Mengetik")
    },
    null,
    { timeout: 90000 }
  )
  const answer = await page.evaluate(() => {
    const bots = document.querySelectorAll(".pinsin-msg.bot")
    return bots[bots.length - 1]?.textContent || ""
  })
  record("assistant replies about the image", answer.length > 20, answer.slice(0, 80))

  await page.goto(`${BASE}/app`, { waitUntil: "networkidle", timeout: 60000 })
  await page.waitForTimeout(2000)
  await page.click("#pinsin-assistant-button")
  await page.waitForTimeout(2500)
  const historyCount = await page.locator(".pinsin-msg").count()
  const historyThumb = await page.locator(".pinsin-msg.user img").count()
  record(
    "conversation survives a reload",
    historyCount > 0 && historyThumb > 0,
    `${historyCount} messages, ${historyThumb} image`
  )

  page.once("dialog", (dialog) => dialog.accept())
  await page.click("#pinsin-assistant-clear")
  await page.waitForTimeout(2000)
  const afterClear = await page.textContent("#pinsin-assistant-log")
  record("clear empties the conversation", /Riwayat percakapan dihapus/.test(afterClear || ""))

  record("no uncaught page errors", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "))
} catch (error) {
  record("browser run", false, error.message)
} finally {
  await browser.close()
}

const failed = results.filter((entry) => !entry.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length ? 1 : 0)
