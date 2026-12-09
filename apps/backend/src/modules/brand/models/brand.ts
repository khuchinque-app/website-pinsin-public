import { model } from "@medusajs/framework/utils"

/**
 * Product brand ("Brand" menu in the storefront). Products are connected to a
 * brand through a module link (see src/links/product-brand.ts).
 */
const Brand = model.define("brand", {
  id: model.id().primaryKey(),
  name: model.text(),
  slug: model.text().unique(),
  logo_url: model.text().nullable(),
  description: model.text().nullable(),
  rank: model.number().default(0),
  is_active: model.boolean().default(true),
  metadata: model.json().nullable(),
})

export default Brand
