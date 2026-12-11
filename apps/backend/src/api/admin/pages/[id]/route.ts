import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"
import { getActorId } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { sanitizeHtml, sanitizeText } from "../../../../lib/sanitize"
import { scheduleSiteRebuild } from "../../../../lib/site-build"

/** GET /admin/pages/:id — one page with its (raw, sanitized) body. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const page = await service.retrieveContentPage(req.params.id)
  res.json({ page })
}

/**
 * POST /admin/pages/:id — save a page. Content changes are versioned: the
 * previous body is stored in the audit entry so it can be reverted.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const current = await service.retrieveContentPage(req.params.id)
  const body = (req.body ?? {}) as Record<string, unknown>
  const patch: Record<string, unknown> = { id: current.id }

  if (body.title !== undefined) {
    const title = sanitizeText(body.title, 120)
    if (!title) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "Judul wajib diisi.")
    }
    patch.title = title
  }
  if (body.body_html !== undefined) patch.body_html = sanitizeHtml(body.body_html)
  if (body.meta_title !== undefined) patch.meta_title = sanitizeText(body.meta_title, 120)
  if (body.meta_description !== undefined) {
    patch.meta_description = sanitizeText(body.meta_description, 300)
  }
  if (body.is_published !== undefined) {
    patch.is_published = Boolean(body.is_published)
  }
  if (body.rank !== undefined) {
    patch.rank = Number.isFinite(Number(body.rank)) ? Number(body.rank) : 0
  }

  // --- article fields (Pusat Edukasi) -------------------------------------
  if (body.page_type !== undefined) {
    patch.page_type = body.page_type === "artikel" ? "artikel" : "halaman"
  }
  if (body.excerpt !== undefined) patch.excerpt = sanitizeText(body.excerpt, 400)
  if (body.author_name !== undefined) {
    patch.author_name = sanitizeText(body.author_name, 120)
  }
  if (body.author_role !== undefined) {
    patch.author_role = sanitizeText(body.author_role, 120)
  }
  if (body.author_photo_url !== undefined) {
    patch.author_photo_url = sanitizeText(body.author_photo_url, 500)
  }
  if (body.og_image_url !== undefined) {
    patch.og_image_url = sanitizeText(body.og_image_url, 500)
  }
  if (body.canonical_url !== undefined) {
    patch.canonical_url = sanitizeText(body.canonical_url, 500)
  }
  if (body.related_handles !== undefined) {
    patch.related_handles = Array.isArray(body.related_handles)
      ? body.related_handles
          .map((handle) => sanitizeText(handle, 120))
          .filter(Boolean)
          .slice(0, 12)
      : []
  }
  if (body.published_at !== undefined) {
    const date = body.published_at ? new Date(String(body.published_at)) : null
    patch.published_at = date && !Number.isNaN(date.getTime()) ? date : null
  }
  // Publishing an article stamps a real date once.
  if (patch.is_published === true && !current.published_at && !patch.published_at) {
    patch.published_at = new Date()
  }
  patch.updated_by = getActorId(req)

  const page = await service.updateContentPages(
    patch as Parameters<StorefrontContentService["updateContentPages"]>[0]
  )

  const changed = Object.keys(patch).filter(
    (key) => key !== "id" && key !== "updated_by"
  )
  if (changed.length) {
    await recordAudit(req.scope, {
      actor_id: getActorId(req),
      action:
        patch.is_published === true
          ? "page.published"
          : patch.is_published === false
            ? "page.unpublished"
            : "page.updated",
      entity: "content_page",
      entity_id: String(current.id),
      details: {
        slug: current.slug,
        changes: changed,
        before: { title: current.title, body_html: current.body_html },
        after:
          patch.body_html !== undefined || patch.title !== undefined
            ? { title: patch.title ?? current.title, body_html: patch.body_html }
            : undefined,
      },
      ip: req.ip ?? null,
    })
  }

  scheduleSiteRebuild(req.scope.resolve("logger") as never)
  res.json({ page })
}

/** DELETE /admin/pages/:id */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const current = await service.retrieveContentPage(req.params.id)
  await service.deleteContentPages(req.params.id)

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "page.deleted",
    entity: "content_page",
    entity_id: String(req.params.id),
    details: { slug: current.slug, title: current.title },
    ip: req.ip ?? null,
  })

  scheduleSiteRebuild(req.scope.resolve("logger") as never)
  res.json({ id: req.params.id, object: "content_page", deleted: true })
}
