import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { B2B_LEAD_MODULE } from "../../../../modules/b2b-lead"
import type B2bLeadService from "../../../../modules/b2b-lead/service"

/** GET /admin/b2b-leads/export — CSV download of every lead. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: B2bLeadService = req.scope.resolve(B2B_LEAD_MODULE)
  const csv = await service.exportCsv()
  const stamp = new Date().toISOString().slice(0, 10)
  res.setHeader("Content-Type", "text/csv; charset=utf-8")
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="prospek-b2b-${stamp}.csv"`
  )
  res.setHeader("X-Robots-Tag", "noindex, nofollow")
  res.send("\uFEFF" + csv)
}
