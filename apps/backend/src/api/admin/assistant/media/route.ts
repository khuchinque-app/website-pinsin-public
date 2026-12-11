import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { resolveActor } from "../../../../lib/roles"
import { MAX_IMAGE_BYTES, saveImage } from "../../../../assistant/media"

/**
 * POST /admin/assistant/media  body: { data: "<base64 or data URL>", mime_type? }
 *
 * Stores a screenshot the staff member attached to the chat bubble. The
 * browser already shrinks the picture before sending it; this route verifies
 * the bytes are a real image and writes it to the private assistant folder.
 * The response id is what the chat route passes to Hermes.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const actor = await resolveActor(req)
  if (!actor?.id) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Sesi admin tidak valid. Silakan login ulang."
    )
  }

  const body = (req.body ?? {}) as { data?: unknown; mime_type?: unknown }
  if (typeof body.data !== "string" || !body.data) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Berkas gambar wajib dikirim.")
  }
  if (body.data.length > Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 200) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Ukuran gambar maksimal 6 MB.")
  }

  try {
    const saved = await saveImage(
      actor.id,
      body.data,
      typeof body.mime_type === "string" ? body.mime_type : undefined
    )
    res.status(201).json({
      media: {
        id: saved.id,
        mime_type: saved.mime_type,
        bytes: saved.bytes,
        url: `/admin/assistant/media/${saved.id}`,
      },
    })
  } catch (error) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      (error as Error).message || "Gambar tidak bisa disimpan."
    )
  }
}
