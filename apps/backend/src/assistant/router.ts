import {
  ASSISTANT_ROUTES,
  ROUTE_BY_KEY,
  STOREFRONT_TARGETS,
  type AssistantRoute,
} from "./catalog"
import { can, type Role } from "../lib/permissions"
import { previewFor, type WriteActionKey } from "./actions"

/**
 * Deterministic router. It runs BEFORE the model and handles the common cases
 * on its own, so navigation keeps working when Hermes is slow or down.
 */
export type AssistantAction = {
  type: "navigate" | "edit"
  target: string
  params: Record<string, string>
}

export type AssistantAnswer = {
  reply: string
  action: AssistantAction | null
  /** "rules" when the deterministic router answered, "hermes" otherwise. */
  source: "rules" | "hermes"
}

/** Full URLs, bare pinsin.io links, and bare shop paths like page.html?slug=x. */
const URL_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?pinsin\.io[^\s<>"']*|\b(?:products|product|page|cart|checkout|confirmation|account|login|brands|about)\.html(?:\?[^\s<>"']*)?/gi

/** Verbs that mean "take me there". */
const NAV_VERBS = [
  "buka",
  "open",
  "pergi",
  "go to",
  "goto",
  "tampilkan",
  "show",
  "lihat",
  "masuk",
  "arahkan",
  "navigasi",
  "ke",
]

/** Verbs that mean "I want to upload a picture". */
const UPLOAD_VERBS = ["upload", "unggah", "ganti", "tambah", "edit", "ubah", "pasang"]

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim()
}

function sanitizeParam(value: string | null, max = 60): string {
  if (!value) {
    return ""
  }
  return value
    .replace(/[<>"'`\\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
}

function allowed(route: AssistantRoute, role: Role): boolean {
  return can(role, route.area, false)
}

function deniedReply(route: AssistantRoute): string {
  return `Maaf, peran Anda tidak punya akses ke ${route.label}. Hubungi superadmin bila perlu.`
}

/** Picks the route whose synonyms match the message best. */
export function matchRouteByKeywords(message: string): AssistantRoute | null {
  const text = normalize(message)
  let best: { route: AssistantRoute; score: number } | null = null

  for (const route of ASSISTANT_ROUTES) {
    let score = 0
    for (const synonym of route.synonyms) {
      const word = synonym.toLowerCase()
      if (word.length < 3) {
        continue
      }
      if (text.includes(word)) {
        // Longer, more specific words win over generic ones ("menu").
        score += word.length
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { route, score }
    }
  }

  return best?.route ?? null
}

/** Whole-word match: "ke" must not match inside "kerja". */
function hasAny(text: string, words: string[]): boolean {
  return words.some((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(text)
  })
}

/**
 * Turns a pasted storefront URL into an admin screen. Returns null when the URL
 * is not one of ours (external links are never followed).
 */
export function matchStorefrontUrl(
  rawUrl: string,
  message: string
): { route: AssistantRoute; params: Record<string, string> } | null {
  // Bare links ("pinsin.io/products.html?kategori=X", "page.html?slug=x")
  // are treated as this shop: the owner often pastes without the scheme.
  const withScheme = /^https?:\/\//i.test(rawUrl)
    ? rawUrl
    : `https://pinsin.io/${rawUrl.replace(/^\/+/, "")}`

  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase()
  const ours =
    host === "pinsin.io" ||
    host === "www.pinsin.io" ||
    host === "admin.pinsin.io" ||
    host === "localhost" ||
    host === "127.0.0.1"
  if (!ours) {
    return null
  }

  const target = STOREFRONT_TARGETS.find((entry) => entry.pathname.test(url.pathname))
  if (!target) {
    return null
  }

  const text = normalize(message)
  const params = target.params ? target.params(url.searchParams) : {}

  // "upload gambar di products.html?kategori=X" -> the media screen, not the
  // product list: the owner wants to change the picture for that category.
  const wantsUpload = hasAny(text, UPLOAD_VERBS) && hasAny(text, ["gambar", "foto", "image", "photo", "upload", "unggah"])
  if (wantsUpload && target.routeKey !== "media") {
    const media = ROUTE_BY_KEY.get("media")
    if (media) {
      return { route: media, params: params.kategori ? { kategori: params.kategori } : {} }
    }
  }

  const route = ROUTE_BY_KEY.get(target.routeKey)
  if (!route) {
    return null
  }
  return { route, params }
}

/** Builds the final answer from a route + params, respecting the role. */
export function answerFor(
  route: AssistantRoute,
  params: Record<string, string>,
  role: Role,
  source: "rules" | "hermes"
): AssistantAnswer {
  if (!allowed(route, role)) {
    return { reply: deniedReply(route), action: null, source }
  }

  const cleanParams: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) {
    if (route.params?.includes(key) && value) {
      cleanParams[key] = sanitizeParam(value)
    }
  }

  const suffix = cleanParams.kategori ? ` untuk kategori ${cleanParams.kategori}` : ""
  return {
    reply: `Membuka ${route.label}${suffix}.`,
    action: { type: "navigate", target: route.key, params: cleanParams },
    source,
  }
}

/**
 * A change the RULES can propose on their own, so the confirm flow works even
 * when Hermes is down. It is only a proposal: the bubble asks first.
 */
export type RuleEdit = {
  target: WriteActionKey
  params: Record<string, string>
  preview: string
  reply: string
}

export function ruleEdit(message: string, role: Role): RuleEdit | null {
  const text = normalize(message)
  if (!can(role, "content", true)) {
    return null
  }

  const close =
    /\b(tutup|tutup toko|close)\b/.test(text) && /\b(toko|shop|store)\b/.test(text)
  const open =
    /\b(buka|buka toko|open)\b/.test(text) && /\b(toko|shop|store)\b/.test(text)
  if (!close && !open) {
    return null
  }

  const params: Record<string, string> = { is_closed: close ? "true" : "false" }
  const quoted = message.match(/["“']([^"”']{3,200})["”']/)
  if (close && quoted?.[1]) {
    params.closed_message = quoted[1]
  }

  return {
    target: "toko.status",
    params,
    preview: previewFor("toko.status", params),
    reply: close
      ? "Saya siap menutup toko. Periksa dulu lalu pilih Setujui."
      : "Saya siap membuka toko kembali. Pilih Setujui untuk melanjutkan.",
  }
}

/**
 * Rule-based attempt. Returns null when the message needs the model.
 */
export function routeByRules(message: string, role: Role): AssistantAnswer | null {
  const text = normalize(message)
  if (!text) {
    return null
  }

  const urls = message.match(URL_PATTERN) || []
  for (const raw of urls) {
    const match = matchStorefrontUrl(raw, message)
    if (match) {
      return answerFor(match.route, match.params, role, "rules")
    }
  }

  const route = matchRouteByKeywords(message)
  if (!route) {
    return null
  }

  const wantsNavigation = hasAny(text, NAV_VERBS) || text.split(" ").length <= 4
  if (!wantsNavigation) {
    return null
  }

  return answerFor(route, {}, role, "rules")
}
