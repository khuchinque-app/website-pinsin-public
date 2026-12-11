import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { resolveActor } from "../../../../lib/roles"
import { clearHistory, loadHistory } from "../../../../assistant/history"

/**
 * GET /admin/assistant/history — the current staff member's recent chat, so
 * the bubble shows it again after a page reload.
 *
 * DELETE /admin/assistant/history — "Hapus riwayat" in the bubble clears the
 * conversation. Uploaded images stay on disk; delete the folder by hand when
 * they are no longer needed.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const actor = await resolveActor(req)
  if (!actor?.id) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Sesi admin tidak valid. Silakan login ulang."
    )
  }

  const turns = await loadHistory(actor.id)
  res.json({ turns })
}

export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const actor = await resolveActor(req)
  if (!actor?.id) {
    throw new MedusaError(
      MedusaError.Types.UNAUTHORIZED,
      "Sesi admin tidak valid. Silakan login ulang."
    )
  }

  await clearHistory(actor.id)
  res.json({ cleared: true })
}
