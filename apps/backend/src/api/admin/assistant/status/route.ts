import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

/**
 * GET /admin/assistant/status — is Hermes reachable right now?
 *
 * Powers the "Online / Mode cepat" dot in the chat bubble. It pings the local
 * bridge only; the browser never talks to Hermes directly. A failure is not an
 * error: the assistant keeps working through the rule router.
 */
export async function GET(_req: MedusaRequest, res: MedusaResponse) {
  const base = (process.env.ASSISTANT_BRIDGE_URL || "http://127.0.0.1:9310/chat").replace(
    /\/chat$/,
    ""
  )
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2000)
  try {
    const response = await fetch(`${base}/health`, { signal: controller.signal })
    const payload = (await response.json()) as { ok?: boolean }
    res.json({ online: response.ok && payload.ok === true, mode: "hermes" })
  } catch {
    res.json({ online: false, mode: "quick" })
  } finally {
    clearTimeout(timer)
  }
}
