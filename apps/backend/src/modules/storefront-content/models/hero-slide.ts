import { model } from "@medusajs/framework/utils"

/**
 * Homepage hero carousel slide. Editable from the Admin UI through
 * /admin/storefront-content — the owner uploads the artwork, this table only
 * stores the copy and the image URL.
 */
const HeroSlide = model.define("hero_slide", {
  id: model.id().primaryKey(),
  title: model.text(),
  subtitle: model.text().nullable(),
  eyebrow: model.text().nullable(),
  badge: model.text().nullable(),
  image_url: model.text().nullable(),
  cta_label: model.text().nullable(),
  cta_url: model.text().nullable(),
  rank: model.number().default(0),
  is_active: model.boolean().default(true),
})

export default HeroSlide
