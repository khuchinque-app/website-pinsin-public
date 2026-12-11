import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"
import { sanitizeHtml, sanitizeText } from "../../../lib/sanitize"
import { scheduleSiteRebuild } from "../../../lib/site-build"

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * GET /admin/pages?type=artikel|halaman — every page, draft or published,
 * with its body. Pusat Edukasi requests type=artikel.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const filters: Record<string, unknown> = {}
  if (req.query.type === "artikel" || req.query.type === "halaman") {
    filters.page_type = req.query.type
  }
  const pages = await service.listContentPages(filters, {
    order: { rank: "ASC" },
  })
  res.json({ pages })
}

/** POST /admin/pages — create a page. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const title = sanitizeText(body.title, 120)
  const slug = String(body.slug ?? "").trim().toLowerCase()

  if (!title) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Judul halaman wajib diisi.")
  }
  if (!SLUG_PATTERN.test(slug)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Slug hanya boleh huruf kecil, angka dan tanda minus (contoh: tentang-kami)."
    )
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const [existing] = await service.listContentPages({ slug })
  if (existing) {
    throw new MedusaError(
      MedusaError.Types.DUPLICATE_ERROR,
      `Halaman dengan slug "${slug}" sudah ada.`
    )
  }

  const page = await service.createContentPages({
    slug,
    title,
    body_html: sanitizeHtml(body.body_html),
    meta_title: sanitizeText(body.meta_title, 120),
    meta_description: sanitizeText(body.meta_description, 300),
    is_published: Boolean(body.is_published),
    rank: Number.isFinite(Number(body.rank)) ? Number(body.rank) : 0,
    page_type: body.page_type === "artikel" ? "artikel" : "halaman",
    excerpt: sanitizeText(body.excerpt, 400),
    author_name: sanitizeText(body.author_name, 120),
    author_role: sanitizeText(body.author_role, 120),
    updated_by: getActorId(req),
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: page.is_published ? "page.published" : "page.created",
    entity: "content_page",
    entity_id: String(page.id),
    details: { slug, title, published: page.is_published },
    ip: req.ip ?? null,
  })

  scheduleSiteRebuild(req.scope.resolve("logger") as never)
  res.status(201).json({ page })
}
