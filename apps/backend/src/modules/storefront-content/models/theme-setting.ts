import { model } from "@medusajs/framework/utils"

/**
 * Singleton (id "default") with the shop's look: logo, favicon, colours, font
 * and button shape. The storefront turns these values into CSS variables, and
 * every value is validated against a safe list before it is saved, so nothing
 * here can inject CSS or JavaScript.
 */
const ThemeSetting = model.define("theme_setting", {
  id: model.id().primaryKey(),
  logo_url: model.text().nullable(),
  favicon_url: model.text().nullable(),
  primary_color: model.text().default("#b3121b"),
  secondary_color: model.text().default("#d4a017"),
  accent_color: model.text().default("#0f5132"),
  bg_color: model.text().default("#fffaf3"),
  text_color: model.text().default("#241c17"),
  font_key: model.text().default("system"),
  button_style: model.text().default("rounded"),
  updated_by: model.text().nullable(),
})

export default ThemeSetting
