import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { BUSINESS_PROFILE_MODULE } from "../../../modules/business-profile"
import type BusinessProfileService from "../../../modules/business-profile/service"
import { getActorId } from "../../../lib/roles"
import { recordAudit } from "../../../lib/audit"
import { sanitizeText, sanitizeUrl } from "../../../lib/sanitize"
import { scheduleSiteRebuild } from "../../../lib/site-build"

const TEXT_FIELDS = [
  "legal_name",
  "brand_name",
  "short_description",
  "street_address",
  "district",
  "city",
  "province",
  "postal_code",
  "phone",
  "whatsapp",
  "email",
  "opening_hours",
  "halal_no",
  "halal_issuer",
  "halal_expiry",
  "pirt_no",
  "bpom_no",
  "contact_person_name",
  "contact_person_role",
  "price_list_version",
] as const

const URL_FIELDS = [
  "google_business_url",
  "gsc_verification",
  "og_image_url",
  "logo_url",
  "contact_person_photo_url",
  "price_list_url",
] as const

const BOOLEAN_FIELDS = [
  "claim_tangan_pertama",
  "claim_manufaktur",
  "claim_maklon",
  "claim_pengiriman_nasional",
  "claim_stok_musiman",
  "feature_maklon_page",
  "feature_kapasitas_page",
  "indexing_enabled",
] as const

function stringList(value: unknown, max = 10): string[] | null {
  if (!Array.isArray(value)) return null
  return value
    .map((entry) => sanitizeText(entry, 200))
    .filter((entry): entry is string => Boolean(entry))
    .slice(0, max)
}

/** GET /admin/business-profile — the fact sheet, including unpublished fields. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service: BusinessProfileService = req.scope.resolve(
    BUSINESS_PROFILE_MODULE
  )
  const profile = await service.getProfile()
  res.json({ profile })
}

/**
 * PUT /admin/business-profile — superadmin-only (enforced in middlewares.ts).
 * Only known fields are accepted; empty strings are stored as null so the
 * generator can omit them instead of printing blanks.
 */
export async function PUT(req: MedusaRequest, res: MedusaResponse) {
  const body = (req.body ?? {}) as Record<string, unknown>
  const service: BusinessProfileService = req.scope.resolve(
    BUSINESS_PROFILE_MODULE
  )
  await service.getProfile()

  const update: Record<string, unknown> = { updated_by: getActorId(req) }

  for (const field of TEXT_FIELDS) {
    if (field in body) update[field] = sanitizeText(body[field], 2000)
  }
  for (const field of URL_FIELDS) {
    if (field in body) update[field] = sanitizeUrl(body[field], "") || null
  }
  for (const field of BOOLEAN_FIELDS) {
    if (field in body) update[field] = Boolean(body[field])
  }
  if ("country_code" in body) {
    const code = String(body.country_code ?? "").trim().toUpperCase()
    update.country_code = /^[A-Z]{2}$/.test(code) ? code : "ID"
  }
  if ("founding_year" in body) {
    const year = Number(body.founding_year)
    update.founding_year =
      Number.isInteger(year) && year > 1800 && year <= new Date().getFullYear()
        ? year
        : null
  }
  if ("alternate_names" in body) {
    update.alternate_names = stringList(body.alternate_names, 8) ?? []
  }
  if ("social_urls" in body) {
    const urls = stringList(body.social_urls, 10) ?? []
    update.social_urls = urls.map((url) => sanitizeUrl(url, "")).filter(Boolean)
  }

  const profile = await service.updateBusinessProfiles({
    id: "default",
    ...update,
  })

  await recordAudit(req.scope, {
    actor_id: getActorId(req),
    action: "business_profile.updated",
    entity: "business_profile",
    entity_id: "default",
    details: { fields: Object.keys(update), indexing_enabled: profile.indexing_enabled },
    ip: req.ip ?? null,
  })

  scheduleSiteRebuild(req.scope.resolve("logger") as never)
  res.json({ profile })
}
