/**
 * Tiny allow-list HTML sanitizer for owner-entered page copy.
 *
 * The rule for this shop: the owner may write rich-looking text, but the
 * storefront renders HTML, so anything that can run code, load remote scripts,
 * or break the layout is removed BEFORE it is stored and again before it is
 * served. No dependency needed; the allow-list is intentionally short.
 */

const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s",
  "ul", "ol", "li", "h2", "h3", "h4", "blockquote",
  "a", "table", "thead", "tbody", "tr", "th", "td", "hr",
])

const ALLOWED_ATTRIBUTES: Record<string, string[]> = {
  a: ["href", "title"],
}

const ALLOWED_HREF = /^(https?:\/\/|mailto:|tel:|\/|#)/i

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

function sanitizeTag(raw: string): string {
  // raw looks like "<a href="x">" or "</p>"
  const closing = /^<\s*\//.test(raw)
  const nameMatch = raw.match(/^<\s*\/?\s*([a-zA-Z0-9]+)/)
  if (!nameMatch) return ""
  const name = nameMatch[1].toLowerCase()
  if (!ALLOWED_TAGS.has(name)) return ""
  if (closing) return `</${name}>`
  if (name === "br") return "<br/>"
  if (name === "hr") return "<hr/>"

  const allowed = ALLOWED_ATTRIBUTES[name] || []
  let attributes = ""
  if (allowed.length) {
    const attributePattern = /([a-zA-Z-]+)\s*=\s*("([^"]*)"|'([^']*)')/g
    let match: RegExpExecArray | null
    while ((match = attributePattern.exec(raw))) {
      const attribute = match[1].toLowerCase()
      if (!allowed.includes(attribute)) continue
      const value = (match[3] ?? match[4] ?? "").trim()
      if (attribute === "href" && !ALLOWED_HREF.test(value)) continue
      if (/javascript:/i.test(value)) continue
      attributes += ` ${attribute}="${value.replace(/"/g, "&quot;")}"`
    }
    if (name === "a" && attributes.includes("href=")) {
      attributes += ' rel="noopener noreferrer"'
    }
  }
  return `<${name}${attributes}>`
}

export function sanitizeHtml(input: unknown): string {
  if (typeof input !== "string") return ""
  // Remove dangerous blocks (content included) before looking at tags.
  let value = input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|svg|math)[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|form|input|button|svg|math)[^>]*\/?>/gi, "")

  let output = ""
  let index = 0
  while (index < value.length) {
    const nextOpen = value.indexOf("<", index)
    if (nextOpen === -1) {
      output += escapeText(value.slice(index))
      break
    }
    output += escapeText(value.slice(index, nextOpen))
    const nextClose = value.indexOf(">", nextOpen)
    if (nextClose === -1) {
      output += escapeText(value.slice(nextOpen))
      break
    }
    output += sanitizeTag(value.slice(nextOpen, nextClose + 1))
    index = nextClose + 1
  }
  return output
}

/** Only relative paths or http(s)/mailto URLs are accepted for links. */
export function sanitizeUrl(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  if (!trimmed) return fallback
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)) return trimmed
  return fallback
}

/** Colour values are restricted to #rgb / #rrggbb (no CSS injection). */
export function sanitizeColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback
}

export function sanitizeOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

export function sanitizeText(value: unknown, maxLength = 500): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().slice(0, maxLength)
  return trimmed.length ? trimmed : null
}
