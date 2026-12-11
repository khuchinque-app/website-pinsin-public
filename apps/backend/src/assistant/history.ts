import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { MedusaError } from "@medusajs/framework/utils"

/**
 * Chat history for the admin bubble, one JSON file per staff member.
 *
 * Stored on disk in `apps/backend/assistant-history/` (or
 * ASSISTANT_HISTORY_DIR) so a page reload keeps the conversation, and so the
 * owner can inspect or delete it without a database client. Writes are atomic
 * (temp file + rename) and serialised per user, because two tabs can post at
 * the same time.
 *
 * The file holds recent conversation text only. It is created 0600 and never
 * contains secrets the assistant did not already answer.
 */
export type ChatTurn = {
  role: "user" | "assistant"
  text: string
  at: string
  /** Id of an image in assistant-media (user turns only). */
  media?: string | null
}

export const MAX_TURNS = 40
const MAX_USER_TEXT = 600

export function historyDir(): string {
  return process.env.ASSISTANT_HISTORY_DIR || path.join(process.cwd(), "assistant-history")
}

function fileFor(userId: string): string {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "User id tidak valid.")
  }
  return path.join(historyDir(), `${userId}.json`)
}

const queues = new Map<string, Promise<unknown>>()

/** Runs one file operation at a time per user. */
function enqueue<T>(userId: string, job: () => Promise<T>): Promise<T> {
  const previous = queues.get(userId) ?? Promise.resolve()
  const next = previous.then(job, job)
  queues.set(
    userId,
    next.catch(() => undefined)
  )
  return next
}

function cleanText(value: unknown): string {
  return typeof value === "string"
    ? value.replace(/\u0000/g, "").slice(0, MAX_USER_TEXT).trim()
    : ""
}

export async function loadHistory(userId: string): Promise<ChatTurn[]> {
  try {
    const raw = await readFile(fileFor(userId), "utf8")
    const parsed = JSON.parse(raw) as { turns?: unknown }
    if (!Array.isArray(parsed.turns)) {
      return []
    }
    return parsed.turns
      .filter((turn): turn is Record<string, unknown> => !!turn && typeof turn === "object")
      .map((turn) => ({
        role: turn.role === "assistant" ? ("assistant" as const) : ("user" as const),
        text: cleanText(turn.text),
        at: typeof turn.at === "string" ? turn.at : new Date().toISOString(),
        media: typeof turn.media === "string" ? turn.media : null,
      }))
      .filter((turn) => turn.text || turn.media)
      .slice(-MAX_TURNS)
  } catch {
    return []
  }
}

export async function appendHistory(
  userId: string,
  turns: ChatTurn[]
): Promise<ChatTurn[]> {
  const usable = turns.filter((turn) => turn.text || turn.media).slice(-MAX_TURNS)
  if (!usable.length) {
    return loadHistory(userId)
  }
  return enqueue(userId, async () => {
    const existing = await loadHistory(userId)
    const merged = [...existing, ...usable].slice(-MAX_TURNS)
    const dir = historyDir()
    await mkdir(dir, { recursive: true, mode: 0o755 })
    const target = fileFor(userId)
    const temp = path.join(dir, `.${path.basename(target)}.${process.pid}.tmp`)
    await writeFile(temp, JSON.stringify({ turns: merged }, null, 2), {
      mode: 0o600,
      flag: "w",
    })
    await rename(temp, target)

    // A file left behind by a deleted user is never served, but keeping the
    // folder from growing without bound is cheap and predictable.
    return merged
  })
}

export async function clearHistory(userId: string): Promise<void> {
  await enqueue(userId, async () => {
    await unlink(fileFor(userId)).catch(() => undefined)
  })
}

/**
 * The most recent exchange, as plain text for the Hermes prompt. Bounded so a
 * long conversation can never bloat the one-shot call.
 */
export function historyForPrompt(turns: ChatTurn[], maxChars = 1400): string {
  const usable = turns.slice(-8)
  if (!usable.length) {
    return "(belum ada percakapan sebelumnya)"
  }
  const lines: string[] = []
  let total = 0
  for (let index = usable.length - 1; index >= 0; index -= 1) {
    const turn = usable[index]
    const label = turn.role === "user" ? "Staf" : "Asisten"
    const text = turn.text.replace(/\s+/g, " ").slice(0, 300)
    if (!text) {
      continue
    }
    const line = `${label}: ${text}`
    if (total + line.length > maxChars) {
      break
    }
    lines.unshift(line)
    total += line.length + 1
  }
  return lines.length ? lines.join("\n") : "(belum ada percakapan sebelumnya)"
}
