import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { resolveActor } from "../../../../../lib/roles"
import { deleteImage, loadImage, readImage } from "../../../../../assistant/media"

/**
 * GET /admin/assistant/media/:id — streams one uploaded screenshot back to the
 * staff member who uploaded it. The bubble uses this for the thumbnail in the
 * chat history; the file is never publicly reachable.
 *
 * DELETE /admin/assistant/media/:id — removes the file from disk.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const actor = await resolveActor(req)
  if (!actor?.id) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Sesi admin tidak valid. Silakan login ulang."
    )
  }

  const image = await readImage(actor.id, req.params.id)
  if (!image) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Gambar tidak ditemukan.")
  }

  const buffer = await loadImage(image)
  res.setHeader("content-type", image.mimeType)
  res.setHeader("content-length", String(buffer.length))
  res.setHeader("cache-control", "private, max-age=300")
  res.setHeader("x-content-type-options", "nosniff")
  res.send(buffer)
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const actor = await resolveActor(req)
  if (!actor?.id) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Sesi admin tidak valid. Silakan login ulang."
    )
  }

  await deleteImage(actor.id, req.params.id)
  res.json({ id: req.params.id, object: "assistant_media", deleted: true })
}
