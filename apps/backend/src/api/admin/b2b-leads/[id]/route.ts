import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { B2B_LEAD_MODULE, LEAD_STATUSES } from "../../../../modules/b2b-lead"
import type B2bLeadService from "../../../../modules/b2b-lead/service"
import { getActorId } from "../../../../lib/roles"
import { recordAudit } from "../../../../lib/audit"
import { sanitizeText } from "../../../../lib/sanitize"

/** PATCH /admin/b2b-leads/:id — change status and add a private note. */
export async function PATCH(req: MedusaRequest, res: MedusaResponse) {
  const service: B2bLeadService = req.scope.resolve(B2B_LEAD_MODULE)
  const id = String(req.params.id)
  const lead = await service.retrieveB2bLead(id)
  if (!lead) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Prospek tidak ditemukan.")
  }

  const body = (req.body ?? {}) as Record<string, unknown>
  const update: Record<string, unknown> = {}

  if ("status" in body) {
    const status = String(body.status)
    if (!(LEAD_STATUSES as readonly string[]).includes(status)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Status prospek tidak dikenal."
      )
    }
    update.status = status
  }
  if ("notes" in body) {
    update.notes = sanitizeText(body.notes, 2000)
  }
  if (!Object.keys(update).length) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Tidak ada perubahan.")
  }

  const saved = await service.updateB2bLeads({ id, ...update })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "b2b_lead.updated",
    entity: "b2b_lead",
    entity_id: id,
    details: { fields: Object.keys(update), status: saved.status },
    ip: req.ip ?? null,
  })

  res.json({ lead: saved })
}

/** DELETE /admin/b2b-leads/:id — remove a test or duplicate enquiry. */
export async function DELETE(req: MedusaRequest, res: MedusaResponse) {
  const service: B2bLeadService = req.scope.resolve(B2B_LEAD_MODULE)
  const id = String(req.params.id)
  await service.deleteB2bLeads(id)

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "b2b_lead.deleted",
    entity: "b2b_lead",
    entity_id: id,
    details: null,
    ip: req.ip ?? null,
  })

  res.status(200).json({ id, object: "b2b_lead", deleted: true })
}
