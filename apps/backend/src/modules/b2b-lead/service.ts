import { MedusaService } from "@medusajs/framework/utils"
import B2bLead from "./models/b2b-lead"

export const LEAD_STATUSES = [
  "baru",
  "dihubungi",
  "sampel_dikirim",
  "mitra_aktif",
  "tidak_lanjut",
] as const

export const BUYER_TYPES = [
  "reseller",
  "agen",
  "distributor",
  "korporat",
  "lainnya",
] as const

class B2bLeadService extends MedusaService({ B2bLead }) {
  /** CSV of every lead, newest first. Used by the admin export button. */
  async exportCsv() {
    const leads = await this.listB2bLeads({}, { order: { created_at: "DESC" } })
    const header = [
      "dibuat",
      "nama",
      "toko_perusahaan",
      "kota",
      "provinsi",
      "tipe_pembeli",
      "perkiraan_volume",
      "whatsapp",
      "email",
      "status",
      "catatan",
      "halaman_asal",
      "sumber_utm",
    ]
    const cell = (value: unknown) => {
      const text = value == null ? "" : String(value)
      return `"${text.replace(/"/g, '""')}"`
    }
    const rows = leads.map((lead) =>
      [
        lead.created_at ? new Date(lead.created_at).toISOString() : "",
        lead.name,
        lead.company_name,
        lead.city,
        lead.province,
        lead.buyer_type,
        lead.est_volume,
        lead.whatsapp,
        lead.email,
        lead.status,
        lead.notes,
        lead.source_page,
        lead.utm_source,
      ]
        .map(cell)
        .join(",")
    )
    return [header.join(","), ...rows].join("\r\n")
  }
}

export default B2bLeadService
