import { model } from "@medusajs/framework/utils"

/**
 * Singleton (id "default") with the copy that is not tied to a product:
 * hero-adjacent promos, the promo banner, footer blurb and the trust badges.
 */
const StorefrontSetting = model.define("storefront_setting", {
  id: model.id().primaryKey(),
  promo_title: model.text().nullable(),
  promo_text: model.text().nullable(),
  promo_cta_label: model.text().nullable(),
  promo_cta_url: model.text().nullable(),
  promo_image_url: model.text().nullable(),
  footer_note: model.text().nullable(),
  trust_items: model.json().nullable(),
  // Store open/closed switch. When closed the storefront hides checkout and
  // shows closed_message instead; the catalogue stays browsable.
  is_closed: model.boolean().default(false),
  closed_message: model.text().nullable(),
  updated_by: model.text().nullable(),
})

export default StorefrontSetting
