import { catalogForPrompt, isKnownRouteKey } from "./catalog"
import { isWriteActionKey, writeActionsForPrompt } from "./actions"
import type { AssistantAction } from "./router"

/**
 * Client for the local Hermes bridge (127.0.0.1 only, shared token).
 *
 * The bridge runs as the OS user that owns Hermes, with a dedicated profile
 * whose tools are all disabled. It is text in, JSON out. If it is down or slow
 * the caller falls back to the rule router — the assistant never depends on it
 * to navigate.
 */
export type HermesResult =
  | { ok: true; reply: string; action: AssistantAction | null }
  | { ok: false; reason: "down" | "timeout" | "bad-output" }

const DEFAULT_URL = "http://127.0.0.1:9310/chat"
const TIMEOUT_MS = 25_000
/** Reading a screenshot takes longer than plain text; the bridge kills at 45 s. */
const IMAGE_TIMEOUT_MS = 50_000

export type HermesContext = {
  /** Absolute path of an uploaded image, readable by the bridge account. */
  imagePath?: string | null
  /** Plain-text recent conversation, from assistant/history.ts. */
  history?: string
  /** Admin page the staff member is looking at, e.g. /app/orders. */
  page?: string | null
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim()
  const start = trimmed.indexOf("{")
  const end = trimmed.lastIndexOf("}")
  if (start === -1 || end === -1 || end <= start) {
    return null
  }
  try {
    return JSON.parse(trimmed.slice(start, end + 1))
  } catch {
    return null
  }
}

/** Validates model output. Unknown keys, external URLs and path tricks die here. */
export function parseModelOutput(
  raw: string
): { reply: string; action: AssistantAction | null } | null {
  const parsed = extractJson(raw)
  if (!parsed || typeof parsed !== "object") {
    return null
  }

  const record = parsed as Record<string, unknown>
  const reply = typeof record.reply === "string" ? record.reply.slice(0, 600) : ""
  if (!reply) {
    return null
  }

  const rawAction = record.action
  if (rawAction === null || rawAction === undefined) {
    return { reply, action: null }
  }
  if (typeof rawAction !== "object") {
    return null
  }

  const action = rawAction as Record<string, unknown>
  const navigate = action.type === "navigate" && isKnownRouteKey(action.target)
  const edit = action.type === "edit" && isWriteActionKey(action.target)
  if (!navigate && !edit) {
    return null
  }

  const params: Record<string, string> = {}
  if (action.params && typeof action.params === "object") {
    for (const [key, value] of Object.entries(action.params as Record<string, unknown>)) {
      if (typeof value === "string" && value.length <= 80) {
        params[key] = value
      }
    }
  }

  return {
    reply,
    action: {
      type: navigate ? "navigate" : "edit",
      target: action.target as string,
      params,
    },
  }
}

export async function askHermes(
  message: string,
  role: string,
  context: HermesContext = {}
): Promise<HermesResult> {
  const url = process.env.ASSISTANT_BRIDGE_URL || DEFAULT_URL
  const token = process.env.ASSISTANT_BRIDGE_TOKEN
  if (!token) {
    return { ok: false, reason: "down" }
  }

  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(),
    context.imagePath ? IMAGE_TIMEOUT_MS : TIMEOUT_MS
  )
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-assistant-token": token,
      },
      body: JSON.stringify({
        message,
        role,
        catalog: `${catalogForPrompt()}\n\nAKSI UBAH (hanya usulan, pengguna harus menyetujui di layar):\n${writeActionsForPrompt()}`,
        history: context.history ?? "",
        page: context.page ?? "",
        image: context.imagePath ?? "",
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      return { ok: false, reason: response.status === 429 ? "timeout" : "down" }
    }

    const payload = (await response.json()) as { output?: string }
    if (typeof payload.output !== "string") {
      return { ok: false, reason: "bad-output" }
    }

    const parsed = parseModelOutput(payload.output)
    if (!parsed) {
      return { ok: false, reason: "bad-output" }
    }
    return { ok: true, reply: parsed.reply, action: parsed.action }
  } catch (error) {
    const aborted = (error as Error)?.name === "AbortError"
    return { ok: false, reason: aborted ? "timeout" : "down" }
  } finally {
    clearTimeout(timer)
  }
}
