import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { B2B_LEAD_MODULE } from "../../../modules/b2b-lead"
import type B2bLeadService from "../../../modules/b2b-lead/service"

/** GET /admin/b2b-leads?status=&buyer_type=&city= — wholesale enquiries. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: B2bLeadService = req.scope.resolve(B2B_LEAD_MODULE)

  const filters: Record<string, unknown> = {}
  for (const key of ["status", "buyer_type", "city", "province"]) {
    const value = req.query[key]
    if (typeof value === "string" && value.trim()) {
      filters[key] = value.trim()
    }
  }

  const leads = await service.listB2bLeads(filters, {
    order: { created_at: "DESC" },
  })
  res.json({ leads })
}
