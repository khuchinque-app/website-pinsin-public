import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"

/**
 * Debounced trigger for scripts/generate-site.cjs.
 *
 * Generating the public HTML is cheap but not instant; a merchant editing ten
 * products in a row should cause one rebuild, not ten. A failed rebuild only
 * logs: the previous HTML keeps being served by nginx.
 */

let timer: NodeJS.Timeout | null = null
let running = false

export function resolveGeneratorScript(): string | null {
  const candidates = [
    // Production: cwd is apps/backend/.medusa/server
    path.resolve(process.cwd(), "..", "..", "..", "..", "scripts", "generate-site.cjs"),
    // Development: cwd is apps/backend
    path.resolve(process.cwd(), "..", "..", "scripts", "generate-site.cjs"),
    path.resolve(process.cwd(), "scripts", "generate-site.cjs"),
  ]
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

export function spawnSiteGenerator(logger?: {
  info?: (message: string) => void
  warn?: (message: string) => void
}): boolean {
  if (running) {
    logger?.info?.("Site generator already running; skipping duplicate trigger")
    return false
  }
  const script = resolveGeneratorScript()
  if (!script) {
    logger?.warn?.("Site generator script not found")
    return false
  }
  running = true
  const child = spawn(process.execPath, [script], {
    cwd: path.dirname(path.dirname(script)),
    detached: true,
    stdio: "ignore",
  })
  child.on("exit", (code) => {
    running = false
    if (code !== 0) {
      logger?.warn?.(`Site generator exited with code ${code}`)
    }
  })
  child.unref()
  logger?.info?.("Site generator started")
  return true
}

/** Rebuild after `delayMs` of quiet; repeated calls reset the timer. */
export function scheduleSiteRebuild(
  logger?: { info?: (message: string) => void; warn?: (message: string) => void },
  delayMs = 10_000
): void {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    spawnSiteGenerator(logger)
  }, delayMs)
  if (typeof timer.unref === "function") timer.unref()
}
