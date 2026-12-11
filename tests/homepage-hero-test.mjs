#!/usr/bin/env node
/**
 * Quick render check for the static homepage hero + category grid.
 *
 *   node tests/homepage-hero-test.mjs [base-url]
 *
 * Uses the local chromium already installed for the assistant tests. Writes a
 * screenshot to /tmp/homepage-desktop.png for a visual look.
 */
import { chromium } from "playwright-core"

const BASE = process.argv[2] || "http://127.0.0.1:8080"
const CHROME = process.env.CHROME_PATH || "/home/khuchinque/.local/bin/chromium"

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const errors = []
page.on("pageerror", (error) => errors.push(error.message))

let failures = 0
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`)
  if (!ok) failures += 1
}

try {
  await page.goto(BASE + "/", { waitUntil: "networkidle", timeout: 45000 })
  await page.waitForTimeout(2500)

  const heroImages = await page.locator("#hero-slides .hero-image img").count()
  const heroLoaded = await page
    .locator("#hero-slides .hero-image img")
    .first()
    .evaluate((img) => img.complete && img.naturalWidth > 100)
    .catch(() => false)
  check("hero shows a banner image", heroImages > 0)
  check("hero image actually loads", heroLoaded)

  const catCards = await page.locator("#category-grid .cat-card:not(.promo)").count()
  const thumbs = await page.locator("#category-grid .cat-card .thumb img").count()
  check("category grid has cards", catCards > 0, `${catCards} cards`)
  check("category cards use product pictures", thumbs > 0, `${thumbs} pictures`)

  const promo = await page.locator("#category-grid .cat-card.promo").count()
  check("promo card is in the grid", promo === 1)

  const trust = await page.locator(".trust .item").count()
  check("trust bar has four items", trust === 4, `${trust} items`)

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  )
  check("no horizontal overflow on desktop", !overflow)

  await page.screenshot({ path: "/tmp/homepage-desktop.png", fullPage: false })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(800)
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  )
  check("no horizontal overflow on mobile", !mobileOverflow)
  const mobileCells = await page.locator("#category-grid .cat-card").count()
  check("category grid still renders on mobile", mobileCells > 0, `${mobileCells} cards`)
  await page.screenshot({ path: "/tmp/homepage-mobile.png", fullPage: false })

  check("no page errors", errors.length === 0, errors.slice(0, 2).join(" | "))
} catch (error) {
  check("render run", false, error.message)
} finally {
  await browser.close()
}

console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`)
process.exit(failures ? 1 : 0)
