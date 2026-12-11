import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { createReadStream, existsSync } from "node:fs"
import { basename, join } from "node:path"
import { B2B_LEAD_MODULE } from "../../../../modules/b2b-lead"
import type B2bLeadService from "../../../../modules/b2b-lead/service"
import { BUSINESS_PROFILE_MODULE } from "../../../../modules/business-profile"
import type BusinessProfileService from "../../../../modules/business-profile/service"

const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".csv": "text/csv; charset=utf-8",
}

function findStaticFile(fileName: string): string | null {
  const candidates = [
    join(process.cwd(), "static", fileName),
    join(process.cwd(), "..", "..", "static", fileName),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

/**
 * GET /store/price-list/download?token=... — personal, expiring link.
 *
 * The master file is never linked publicly. The token belongs to one lead, is
 * time-limited and every download is counted. Token checks and file paths are
 * not logged.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const token = String(req.query.token ?? "").trim()
  if (!token || !/^[a-f0-9]{20,80}$/.test(token)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Tautan unduhan tidak valid.")
  }

  const leadService: B2bLeadService = req.scope.resolve(B2B_LEAD_MODULE)
  const [lead] = await leadService.listB2bLeads({ price_list_token: token })
  if (!lead) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Tautan unduhan tidak ditemukan. Silakan isi formulir kembali."
    )
  }

  const expires = lead.token_expires_at ? new Date(lead.token_expires_at) : null
  if (!expires || expires.getTime() < Date.now()) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Tautan unduhan sudah kedaluwarsa. Silakan isi formulir kembali untuk mendapatkan tautan baru."
    )
  }

  const profileService: BusinessProfileService = req.scope.resolve(
    BUSINESS_PROFILE_MODULE
  )
  const profile = await profileService.getProfile()
  const fileName = profile.price_list_url
    ? basename(String(profile.price_list_url).split("?")[0])
    : ""
  const filePath = fileName ? findStaticFile(fileName) : null
  if (!filePath) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Daftar harga belum tersedia. Silakan hubungi kami melalui WhatsApp."
    )
  }

  await leadService.updateB2bLeads({
    id: lead.id,
    download_count: Number(lead.download_count ?? 0) + 1,
  })

  const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase()
  res.setHeader("Content-Type", CONTENT_TYPES[extension] || "application/octet-stream")
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`)
  res.setHeader("X-Robots-Tag", "noindex, nofollow")
  res.setHeader("Cache-Control", "private, no-store")
  createReadStream(filePath).pipe(res)
}
