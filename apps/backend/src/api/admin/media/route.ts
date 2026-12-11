import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { STOREFRONT_CONTENT_MODULE } from "../../../modules/storefront-content"
import type StorefrontContentService from "../../../modules/storefront-content/service"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"
import { sanitizeText, sanitizeUrl } from "../../../lib/sanitize"

const IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]
const MAX_BYTES = 8 * 1024 * 1024

/**
 * GET /admin/media — the photo library.
 * POST /admin/media — register a file that was already uploaded through
 *      /admin/uploads (that route writes to the persistent static folder).
 *
 * Files are uploaded by the Media screen with FormData to /admin/uploads; this
 * route only stores the URL plus the owner's alt text so the image can be
 * found again and reused on other screens.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const media = await service.listMediaAssets({}, { order: { created_at: "DESC" } })
  res.json({ media })
}

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const url = sanitizeUrl(body.url, "")
  if (!url) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "URL file wajib diisi.")
  }

  const mime = typeof body.mime_type === "string" ? body.mime_type : null
  if (mime && !IMAGE_TYPES.includes(mime) && !mime.startsWith("image/")) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Hanya berkas gambar yang boleh masuk perpustakaan media."
    )
  }
  const size = Number(body.size_bytes)
  if (Number.isFinite(size) && size > MAX_BYTES) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Ukuran gambar maksimal 8 MB."
    )
  }

  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const asset = await service.createMediaAssets({
    url,
    file_key: sanitizeText(body.file_key, 300),
    filename: sanitizeText(body.filename, 200),
    alt_text: sanitizeText(body.alt_text, 200),
    category: sanitizeText(body.category, 60),
    mime_type: mime,
    size_bytes: Number.isFinite(size) ? size : null,
    created_by: getActorId(req),
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "media.uploaded",
    entity: "media_asset",
    entity_id: String(asset.id),
    details: { filename: asset.filename, size_bytes: asset.size_bytes },
    ip: req.ip ?? null,
  })

  res.status(201).json({ media: asset })
}
