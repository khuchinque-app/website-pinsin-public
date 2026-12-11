import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { resolveActor } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { routeByRules, ruleEdit } from "../../../../assistant/router"
import { askHermes } from "../../../../assistant/hermes"
import { readImage } from "../../../../assistant/media"
import { appendHistory, historyForPrompt, loadHistory } from "../../../../assistant/history"
import { ROUTE_BY_KEY } from "../../../../assistant/catalog"
import {
  WRITE_ACTIONS,
  isWriteActionKey,
  previewFor,
  sanitizeWriteParams,
} from "../../../../assistant/actions"
import { can, type Role } from "../../../../lib/permissions"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"

const MAX_MESSAGE = 500
const MEDIA_ID = /^\d{10,16}-[a-f0-9]{12}\.(jpg|png|webp|gif)$/
const ADMIN_PAGE = /^\/app[A-Za-z0-9/_-]*$/

type ChatAction = {
  type: "navigate" | "edit"
  target: string
  params: Record<string, string>
  /** Set for navigate: the real admin path. */
  path: string
  /** Set for edit: the sentence shown on the confirmation card. */
  preview: string
}

/**
 * Turns a catalog path plus params into the real admin path. Detail screens
 * need an id, so a slug/handle from a pasted shop URL is resolved here.
 */
async function resolvePath(
  req: MedusaRequest,
  basePath: string,
  params: Record<string, string>
): Promise<{ path: string; consumed: string[] }> {
  const unchanged = { path: basePath, consumed: [] as string[] }
  try {
    if (basePath === "/app/halaman" && params.slug) {
      const service: StorefrontContentService = req.scope.resolve(
        STOREFRONT_CONTENT_MODULE
      )
      const [page] = await service.listContentPages({ slug: params.slug })
      if (page?.id) {
        return { path: `/app/halaman/${page.id}`, consumed: ["slug"] }
      }
      return { path: "/app/halaman", consumed: ["slug"] }
    }

    if (basePath === "/app/products" && (params.id || params.handle)) {
      const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
      const filters = params.id ? { id: params.id } : { handle: params.handle }
      const { data } = await query.graph({
        entity: "product",
        fields: ["id"],
        filters,
      })
      if (data?.[0]?.id) {
        return { path: `/app/products/${data[0].id}`, consumed: ["id", "handle"] }
      }
      return { path: "/app/products", consumed: ["id", "handle"] }
    }
  } catch {
    // A failed lookup must never block navigation: fall back to the list screen.
    return unchanged
  }

  return unchanged
}

/**
 * POST /admin/assistant/chat
 *
 * The admin chat bubble. Authenticated staff only (Medusa authenticates every
 * /admin route; the role is read from user.metadata.role).
 *
 *   1. deterministic rules (URLs + keywords) — always available
 *   2. Hermes (restricted profile) for anything the rules do not cover
 *   3. quick mode notice when Hermes is down
 *
 * A message may carry `media_id` (an image uploaded through
 * POST /admin/assistant/media). Hermes then reads the screenshot itself. The
 * last turns of this staff member's history are sent as context too, so a
 * follow-up question like "dan yang tadi?" still makes sense.
 *
 * An "edit" proposal is returned, never executed: the browser shows a
 * Setujui / Tolak card and POST /admin/assistant/action runs it on approval.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const actor = await resolveActor(req)
  if (!actor) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Sesi admin tidak valid. Silakan login ulang."
    )
  }

  const body = (req.body ?? {}) as {
    message?: unknown
    media_id?: unknown
    page?: unknown
  }
  let message = typeof body.message === "string" ? body.message.trim() : ""
  const mediaId =
    typeof body.media_id === "string" && MEDIA_ID.test(body.media_id)
      ? body.media_id
      : null
  if (mediaId && !message) {
    message = "Tolong lihat gambar yang saya lampirkan, lalu bantu saya."
  }
  if (!message) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Pesan tidak boleh kosong.")
  }
  if (message.length > MAX_MESSAGE) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Pesan terlalu panjang (maksimal ${MAX_MESSAGE} karakter).`
    )
  }
  if (body.media_id && !mediaId) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Gambar tidak valid.")
  }

  // The image must belong to this staff member; one admin cannot read another
  // admin's screenshot by guessing an id.
  const image = mediaId ? await readImage(actor.id ?? "", mediaId) : null
  if (mediaId && !image) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Gambar tidak ditemukan atau sudah dihapus. Silakan unggah ulang."
    )
  }
  const page =
    typeof body.page === "string" && ADMIN_PAGE.test(body.page)
      ? body.page.slice(0, 120)
      : null

  const role: Role = actor.role
  let reply = ""
  let action: ChatAction | null = null
  let source: "rules" | "hermes" | "fallback" = "rules"

  // With an image the question is about what is on screen, so the keyword
  // router would only get in the way.
  const proposed = image ? null : ruleEdit(message, role)
  if (proposed) {
    reply = proposed.reply
    action = {
      type: "edit",
      target: proposed.target,
      params: proposed.params,
      path: "",
      preview: proposed.preview,
    }
  }

  const ruled = proposed || image ? null : routeByRules(message, role)
  if (ruled) {
    reply = ruled.reply
    action = ruled.action
      ? { ...ruled.action, type: "navigate", path: "", preview: "" }
      : null
  } else if (!proposed) {
    const history = image ? [] : await loadHistory(actor.id ?? "")
    const hermes = await askHermes(message, role, {
      imagePath: image?.filePath ?? null,
      // A fresh screenshot is self-contained; old turns would only pull the
      // answer away from what is actually visible.
      history: image
        ? "(staf baru melampirkan gambar; fokus pada isi gambar)"
        : historyForPrompt(history),
      page,
    })
    if (hermes.ok) {
      source = "hermes"
      reply = hermes.reply
      const modelAction = hermes.action

      if (modelAction?.type === "navigate") {
        const route = ROUTE_BY_KEY.get(modelAction.target)
        if (!route || !can(role, route.area, false)) {
          reply = "Maaf, saya tidak bisa membuka layar itu untuk peran Anda."
        } else {
          const params: Record<string, string> = {}
          for (const [key, value] of Object.entries(modelAction.params)) {
            if (route.params?.includes(key) && typeof value === "string") {
              params[key] = value.slice(0, 60)
            }
          }
          action = { type: "navigate", target: route.key, params, path: "", preview: "" }
        }
      } else if (modelAction?.type === "edit" && isWriteActionKey(modelAction.target)) {
        const def = WRITE_ACTIONS[modelAction.target]
        if (!can(role, def.area, true)) {
          reply = `Maaf, peran Anda tidak boleh mengubah ${def.label.toLowerCase()}.`
        } else {
          const params = sanitizeWriteParams(modelAction.target, modelAction.params)
          action = {
            type: "edit",
            target: modelAction.target,
            params,
            path: "",
            preview: previewFor(modelAction.target, params),
          }
        }
      }
    } else {
      source = "fallback"
      reply = image
        ? "Gambar sudah tersimpan, tetapi Hermes sedang tidak merespons sehingga saya belum bisa membacanya. Coba lagi sebentar, atau buka layar Media untuk memakai gambar ini."
        : "Hermes tidak merespons, memakai mode cepat. Coba sebutkan nama layar yang Anda cari, misalnya \"buka media\" atau \"buka pesanan\"."
    }
  }

  // Resolve a catalog key to a real admin path, server-side.
  if (action && action.type === "navigate") {
    const route = ROUTE_BY_KEY.get(action.target)
    if (!route) {
      action = null
    } else {
      const resolved = await resolvePath(req, route.path, action.params)
      const remaining: Record<string, string> = {}
      for (const [key, value] of Object.entries(action.params)) {
        if (!resolved.consumed.includes(key)) {
          remaining[key] = value
        }
      }
      action = { ...action, params: remaining, path: resolved.path }
    }
  }

  if (!reply) {
    reply =
      "Maaf, saya belum menangkap maksudnya. Sebutkan nama layar, misalnya \"buka media\" atau \"buka pesanan\"."
  }

  // Keep the conversation for the next page load and as context for Hermes.
  await appendHistory(actor.id ?? "", [
    {
      role: "user",
      text: message,
      at: new Date().toISOString(),
      media: image?.id ?? null,
    },
    { role: "assistant", text: reply, at: new Date().toISOString() },
  ])

  // Audit without storing the full text: 200 characters is enough to explain
  // what happened and never contains a secret the owner typed by accident.
  await recordAudit(req.scope, {
    actor_id: actor.id,
    action: "assistant.chat",
    entity: "admin_user",
    entity_id: actor.id ?? "unknown",
    details: {
      intent: action?.target ?? null,
      type: action?.type ?? null,
      source,
      message: message.slice(0, 200),
      media: image ? "attached" : null,
      page,
    },
    ip: req.ip ?? null,
  })

  res.json({ reply, action, source, media_id: image?.id ?? null })
}
