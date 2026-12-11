import { MedusaService } from "@medusajs/framework/utils"
import BusinessProfile from "./models/business-profile"

export const BUSINESS_PROFILE_DEFAULTS = {
  id: "default",
  brand_name: "PINSIN SNACK",
  country_code: "ID",
  whatsapp: "6282115158383",
  alternate_names: ["Pinsin Snack", "Toko Snack Pinsin"],
  claim_pengiriman_nasional: false,
  claim_stok_musiman: false,
  indexing_enabled: false,
} as unknown as Record<string, unknown>

class BusinessProfileService extends MedusaService({ BusinessProfile }) {
  /** The profile row, created with safe defaults on first read. */
  async getProfile() {
    const [existing] = await this.listBusinessProfiles({ id: "default" })
    if (existing) return existing
    return this.createBusinessProfiles(BUSINESS_PROFILE_DEFAULTS)
  }

  /**
   * Public payload. Only real, filled fields are returned; the template code
   * decides per field whether it may appear, so nothing has to invent values.
   */
  async getPublicProfile() {
    const profile = await this.getProfile()
    const claim = (value: boolean) => Boolean(value)
    const filled = (value: unknown) =>
      typeof value === "string" ? value.trim().length > 0 : value != null

    const address = {
      street: filled(profile.street_address) ? profile.street_address : null,
      district: filled(profile.district) ? profile.district : null,
      city: filled(profile.city) ? profile.city : null,
      province: filled(profile.province) ? profile.province : null,
      postal_code: filled(profile.postal_code) ? profile.postal_code : null,
      country_code: profile.country_code || "ID",
    }
    const hasAddress = Boolean(address.street && address.city && address.province)

    return {
      legal_name: profile.legal_name || null,
      brand_name: profile.brand_name || null,
      alternate_names: Array.isArray(profile.alternate_names)
        ? profile.alternate_names.filter((name) => typeof name === "string" && name.trim())
        : [],
      founding_year: profile.founding_year || null,
      short_description: profile.short_description || null,
      address,
      has_address: hasAddress,
      phone: profile.phone || null,
      whatsapp: profile.whatsapp || null,
      email: profile.email || null,
      opening_hours: profile.opening_hours || null,
      google_business_url: profile.google_business_url || null,
      social_urls: Array.isArray(profile.social_urls)
        ? profile.social_urls.filter((url) => typeof url === "string" && url.trim())
        : [],
      gsc_verification: profile.gsc_verification || null,
      og_image_url: profile.og_image_url || null,
      logo_url: profile.logo_url || null,
      halal_no: profile.halal_no ? profile.halal_no : null,
      halal_issuer: profile.halal_issuer || null,
      halal_expiry: profile.halal_expiry || null,
      pirt_no: profile.pirt_no || null,
      bpom_no: profile.bpom_no || null,
      author: profile.contact_person_name
        ? {
            name: profile.contact_person_name,
            role: profile.contact_person_role || null,
            photo_url: profile.contact_person_photo_url || null,
          }
        : null,
      price_list_available: Boolean(profile.price_list_url),
      claims: {
        tangan_pertama: claim(profile.claim_tangan_pertama),
        manufaktur: claim(profile.claim_manufaktur),
        maklon: claim(profile.claim_maklon),
        pengiriman_nasional: claim(profile.claim_pengiriman_nasional),
        stok_musiman: claim(profile.claim_stok_musiman),
      },
      features: {
        maklon_page: claim(profile.feature_maklon_page),
        kapasitas_page: claim(profile.feature_kapasitas_page),
      },
      indexing_enabled: claim(profile.indexing_enabled),
    }
  }
}

export default BusinessProfileService
