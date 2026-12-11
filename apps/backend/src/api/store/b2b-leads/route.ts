import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { z } from "@medusajs/framework/zod"
import { randomBytes } from "node:crypto"
import { B2B_LEAD_MODULE } from "../../../modules/b2b-lead"
import type B2bLeadService from "../../../modules/b2b-lead/service"
import { BUSINESS_PROFILE_MODULE } from "../../../modules/business-profile"
import type BusinessProfileService from "../../../modules/business-profile/service"

export const CONSENT_TEXT_VERSION = "2026-12-v1"
const TOKEN_DAYS = 14

const leadSchema = z.object({
  name: z.string().trim().min(2, "Nama wajib diisi.").max(120),
  company_name: z.string().trim().max(160).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  province: z.string().trim().max(80).optional().or(z.literal("")),
  buyer_type: z.enum(["reseller", "agen", "distributor", "korporat", "lainnya"]),
  est_volume: z.string().trim().max(120).optional().or(z.literal("")),
  whatsapp: z
    .string()
    .trim()
    .regex(/^(?:\+62|62|0)8[1-9][0-9]{6,11}$/, "Format WhatsApp tidak valid (contoh: 08123456789)."),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .or(z.literal(""))
    .refine((value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), {
      message: "Format email tidak valid.",
    }),
  message: z.string().trim().max(2000).optional().or(z.literal("")),
  source_page: z.string().trim().max(200).optional().or(z.literal("")),
  utm_source: z.string().trim().max(80).optional().or(z.literal("")),
  utm_medium: z.string().trim().max(80).optional().or(z.literal("")),
  utm_campaign: z.string().trim().max(80).optional().or(z.literal("")),
  consent: z.literal(true, {
    message: "Persetujuan pemrosesan data wajib dicentang.",
  }),
  // Honeypot: bots fill hidden fields, humans never see them. The field is
  // accepted and then ignored, so a bot sees a normal success response.
  website: z.string().max(200).optional().or(z.literal("")),
})

const clean = (value: string | undefined) => {
  const trimmed = (value ?? "").trim()
  return trimmed.length ? trimmed : null
}

/**
 * POST /store/b2b-leads — the public wholesale enquiry form.
 *
 * Validates with zod, silently accepts honeypot submissions without storing
 * them, records UU PDP consent, and returns the personal expiring price-list
 * link plus a prefilled WhatsApp deep link.
 */
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const parsed = leadSchema.safeParse(req.body ?? {})
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      issue?.message || "Data formulir belum lengkap."
    )
  }
  const input = parsed.data

  // Honeypot tripped: pretend success, store nothing.
  if (input.website) {
    return res.status(201).json({ accepted: true })
  }

  const leadService: B2bLeadService = req.scope.resolve(B2B_LEAD_MODULE)
  const profileService: BusinessProfileService = req.scope.resolve(
    BUSINESS_PROFILE_MODULE
  )
  const profile = await profileService.getProfile()

  const token = randomBytes(24).toString("hex")
  const expires = new Date(Date.now() + TOKEN_DAYS * 24 * 60 * 60 * 1000)

  const lead = await leadService.createB2bLeads({
    name: input.name,
    company_name: clean(input.company_name),
    city: clean(input.city),
    province: clean(input.province),
    buyer_type: input.buyer_type,
    est_volume: clean(input.est_volume),
    whatsapp: input.whatsapp.replace(/[\s-]/g, ""),
    email: clean(input.email),
    message: clean(input.message),
    source_page: clean(input.source_page),
    status: "baru",
    consent_at: new Date(),
    consent_text_version: CONSENT_TEXT_VERSION,
    price_list_token: token,
    token_expires_at: expires,
    download_count: 0,
    utm_source: clean(input.utm_source),
    utm_medium: clean(input.utm_medium),
    utm_campaign: clean(input.utm_campaign),
  })

  const number = (profile.whatsapp || "").replace(/[^0-9]/g, "")
  const whatsappText = encodeURIComponent(
    `Halo Pinsin Snack, saya ${input.name}${input.company_name ? ` dari ${input.company_name}` : ""}` +
      `${input.city ? ` (${input.city})` : ""}. Saya ingin bertanya tentang harga grosir.`
  )

  res.status(201).json({
    accepted: true,
    lead_id: lead.id,
    // Relative so it works on every host; the server verifies the token.
    price_list_url: profile.price_list_url
      ? `/store/price-list/download?token=${token}`
      : null,
    token_expires_at: expires.toISOString(),
    whatsapp_url: number ? `https://wa.me/${number}?text=${whatsappText}` : null,
    message:
      "Terima kasih. Tim Pinsin Snack akan menghubungi Anda melalui WhatsApp.",
  })
}
