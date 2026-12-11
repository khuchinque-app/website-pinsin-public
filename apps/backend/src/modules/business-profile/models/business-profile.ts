import { model } from "@medusajs/framework/utils"

/**
 * Single source of truth for the shop's public business facts and the switches
 * that decide which claims and pages may be shown. Everything here is entered
 * by the owner in "Profil Bisnis & Legalitas"; nothing is guessed by code.
 *
 * Empty fields are omitted from generated pages, JSON-LD, sitemap and llms.txt
 * instead of being replaced with placeholders.
 */
const BusinessProfile = model.define("business_profile", {
  id: model.id().primaryKey(),

  // Identity
  legal_name: model.text().nullable(),
  brand_name: model.text().nullable(),
  alternate_names: model.json().nullable(),
  founding_year: model.number().nullable(),
  short_description: model.text().nullable(),

  // Address (must match Google Business Profile exactly)
  street_address: model.text().nullable(),
  district: model.text().nullable(),
  city: model.text().nullable(),
  province: model.text().nullable(),
  postal_code: model.text().nullable(),
  country_code: model.text().default("ID"),

  // Contact
  phone: model.text().nullable(),
  whatsapp: model.text().nullable(),
  email: model.text().nullable(),
  opening_hours: model.text().nullable(),
  google_business_url: model.text().nullable(),
  social_urls: model.json().nullable(),

  // Web / SEO
  gsc_verification: model.text().nullable(),
  og_image_url: model.text().nullable(),
  logo_url: model.text().nullable(),

  // Legal documents (only shown when filled)
  halal_no: model.text().nullable(),
  halal_issuer: model.text().nullable(),
  halal_expiry: model.text().nullable(),
  pirt_no: model.text().nullable(),
  bpom_no: model.text().nullable(),

  // Named author for articles; never invented
  contact_person_name: model.text().nullable(),
  contact_person_role: model.text().nullable(),
  contact_person_photo_url: model.text().nullable(),

  // Wholesale price-list file (served only through an expiring token link)
  price_list_url: model.text().nullable(),
  price_list_version: model.text().nullable(),

  // Claims: OFF until the owner confirms them
  claim_tangan_pertama: model.boolean().default(false),
  claim_manufaktur: model.boolean().default(false),
  claim_maklon: model.boolean().default(false),
  claim_pengiriman_nasional: model.boolean().default(false),
  claim_stok_musiman: model.boolean().default(false),

  // Conditional public pages
  feature_maklon_page: model.boolean().default(false),
  feature_kapasitas_page: model.boolean().default(false),

  // Google indexing master switch (OFF until the owner launches)
  indexing_enabled: model.boolean().default(false),

  updated_by: model.text().nullable(),
})

export default BusinessProfile
