import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getActorId } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { spawnSiteGenerator } from "../../../../lib/site-build"

/**
 * POST /admin/site/regenerate — rebuild the public static pages now.
 * Used by the "Perbarui halaman publik" buttons; role: content write.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const logger = req.scope.resolve("logger")
  const started = spawnSiteGenerator(logger as never)

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "site.regenerate",
    entity: "site",
    entity_id: "public",
    details: { started },
    ip: req.ip ?? null,
  })

  res.status(202).json({
    accepted: true,
    started,
    message: started
      ? "Halaman publik sedang diperbarui. Perubahan terlihat dalam kurang dari satu menit."
      : "Pembaruan sedang berjalan. Silakan coba lagi sebentar lagi.",
  })
}
