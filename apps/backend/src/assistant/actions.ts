import type { MedusaRequest } from "@medusajs/framework/http"
import type { Area, Role } from "../lib/permissions"
import { can } from "../lib/permissions"
import { getActorId } from "../lib/roles"
import { STOREFRONT_CONTENT_MODULE } from "../modules/storefront-content"
import type StorefrontContentService from "../modules/storefront-content/service"

/**
 * The only changes the assistant may PROPOSE.
 *
 * A proposal is never executed by the model. The chat route returns it to the
 * browser, the bubble shows a "Setujui / Tolak" card, and only an explicit
 * click on "Setujui" calls POST /admin/assistant/action, which re-validates
 * everything here (role, key, field names, lengths) before touching the DB.
 */
export type WriteActionKey = "halaman.update" | "toko.status" | "media.kategori"

export type WriteActionDef = {
  key: WriteActionKey
  label: string
  area: Area
  /** Field names the model may use. Anything else is dropped. */
  fields: string[]
  /** Max length per field. */
  limits: Record<string, number>
}

export const WRITE_ACTIONS: Record<WriteActionKey, WriteActionDef> = {
  "halaman.update": {
    key: "halaman.update",
    label: "Ubah halaman",
    area: "content",
    fields: ["slug", "title", "body_html", "is_published"],
    limits: { slug: 120, title: 160, body_html: 20000, is_published: 5 },
  },
  "toko.status": {
    key: "toko.status",
    label: "Buka / tutup toko",
    area: "content",
    fields: ["is_closed", "closed_message"],
    limits: { is_closed: 5, closed_message: 300 },
  },
  "media.kategori": {
    key: "media.kategori",
    label: "Ubah kategori foto",
    area: "content",
    fields: ["id", "kategori"],
    limits: { id: 60, kategori: 60 },
  },
}

/** The write actions as plain text for the model prompt. */
export function writeActionsForPrompt(): string {
  return Object.values(WRITE_ACTIONS)
    .map((action) => `- ${action.key} | ${action.label} | field: ${action.fields.join(", ")}`)
    .join("\n")
}

export function isWriteActionKey(value: unknown): value is WriteActionKey {
  return typeof value === "string" && value in WRITE_ACTIONS
}

/** Keeps only known fields, trimmed and length-capped. */
export function sanitizeWriteParams(
  key: WriteActionKey,
  params: Record<string, unknown>
): Record<string, string> {
  const def = WRITE_ACTIONS[key]
  const clean: Record<string, string> = {}
  for (const field of def.fields) {
    const raw = params[field]
    if (typeof raw === "string") {
      clean[field] = raw.trim().slice(0, def.limits[field] ?? 200)
    } else if (typeof raw === "boolean") {
      clean[field] = String(raw)
    }
  }
  return clean
}

/** Human sentence shown on the confirmation card. */
export function previewFor(key: WriteActionKey, params: Record<string, string>): string {
  switch (key) {
    case "halaman.update": {
      const parts: string[] = []
      if (params.title) parts.push(`judul menjadi "${params.title}"`)
      if (params.body_html) parts.push("isi halaman diperbarui")
      if (params.is_published !== undefined) {
        parts.push(params.is_published === "true" ? "halaman diterbitkan" : "halaman disembunyikan")
      }
      return `Ubah halaman "${params.slug}": ${parts.join(", ") || "tanpa perubahan"}.`
    }
    case "toko.status":
      return params.is_closed === "true"
        ? "Tutup toko (checkout diblokir, pengunjung melihat pesan toko tutup)."
        : "Buka toko kembali."
    case "media.kategori":
      return `Ubah kategori foto menjadi "${params.kategori}".`
    default:
      return ""
  }
}

export type ExecuteResult = { ok: boolean; message: string }

/** Runs an approved change. Re-checks the role and the key. */
export async function executeWriteAction(
  req: MedusaRequest,
  role: Role,
  key: WriteActionKey,
  rawParams: Record<string, unknown>
): Promise<ExecuteResult> {
  const def = WRITE_ACTIONS[key]
  if (!can(role, def.area, true)) {
    return { ok: false, message: "Peran Anda tidak boleh mengubah bagian ini." }
  }

  const params = sanitizeWriteParams(key, rawParams)
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )

  try {
    switch (key) {
      case "halaman.update": {
        if (!params.slug) {
          return { ok: false, message: "Slug halaman wajib diisi." }
        }
        const [page] = await service.listContentPages({ slug: params.slug })
        if (!page) {
          return { ok: false, message: `Halaman "${params.slug}" tidak ditemukan.` }
        }
        await service.updateContentPages({
          id: page.id,
          ...(params.title ? { title: params.title } : {}),
          ...(params.body_html ? { body_html: params.body_html } : {}),
          ...(params.is_published !== undefined
            ? { is_published: params.is_published === "true" }
            : {}),
          updated_by: getActorId(req),
        } as unknown as Parameters<StorefrontContentService["updateContentPages"]>[0])
        return { ok: true, message: `Halaman "${page.title}" diperbarui.` }
      }

      case "toko.status": {
        const settings = await service.getSettings()
        const isClosed = params.is_closed === "true"
        await service.updateStorefrontSettings({
          id: settings.id,
          is_closed: isClosed,
          closed_message: params.closed_message || settings.closed_message || null,
          updated_by: getActorId(req),
        })
        return { ok: true, message: isClosed ? "Toko ditutup." : "Toko dibuka." }
      }

      case "media.kategori": {
        if (!params.id || !params.kategori) {
          return { ok: false, message: "Foto dan kategori wajib diisi." }
        }
        await service.updateMediaAssets({ id: params.id, category: params.kategori })
        return { ok: true, message: `Kategori foto diubah menjadi "${params.kategori}".` }
      }

      default:
        return { ok: false, message: "Perubahan tidak dikenal." }
    }
  } catch (error) {
    return { ok: false, message: `Gagal menyimpan: ${(error as Error).message}` }
  }
}
