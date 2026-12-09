import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { STOREFRONT_CONTENT_MODULE } from "../../../../modules/storefront-content"
import type StorefrontContentService from "../../../../modules/storefront-content/service"
import { getActorId } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { sanitizeText } from "../../../../lib/sanitize"

/** POST /admin/media/:id — rename / set alt text. */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const asset = await service.retrieveMediaAsset(req.params.id)
  const updated = await service.updateMediaAssets({
    id: asset.id,
    alt_text:
      body.alt_text !== undefined ? sanitizeText(body.alt_text, 200) : asset.alt_text,
    filename:
      body.filename !== undefined
        ? sanitizeText(body.filename, 200) ?? asset.filename
        : asset.filename,
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "media.updated",
    entity: "media_asset",
    entity_id: String(asset.id),
    details: { alt_text: updated.alt_text },
    ip: req.ip ?? null,
  })

  res.json({ media: updated })
}

/**
 * DELETE /admin/media/:id — removes the library entry and the file on disk.
 * The file provider refuses keys outside the upload folder.
 */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service: StorefrontContentService = req.scope.resolve(
    STOREFRONT_CONTENT_MODULE
  )
  const asset = await service.retrieveMediaAsset(req.params.id)
  const logger = req.scope.resolve("logger") as { warn: (m: string) => void }

  if (asset.file_key) {
    try {
      const fileService = req.scope.resolve("file") as unknown as {
        deleteFiles: (ids: string | string[]) => Promise<unknown>
      }
      await fileService.deleteFiles(asset.file_key)
    } catch (error) {
      logger.warn(`Media file not deleted from disk: ${(error as Error).message}`)
    }
  }

  await service.deleteMediaAssets(asset.id)

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "media.deleted",
    entity: "media_asset",
    entity_id: String(asset.id),
    details: { filename: asset.filename, url: asset.url },
    ip: req.ip ?? null,
  })

  res.json({ id: asset.id, object: "media_asset", deleted: true })
}
