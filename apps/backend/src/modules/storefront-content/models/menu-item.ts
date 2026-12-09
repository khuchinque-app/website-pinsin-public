import { model } from "@medusajs/framework/utils"

/**
 * One link in the shop's header navigation or the footer link list.
 * `location` = "header" | "footer"; `group_label` groups footer links under a
 * column heading. The URL is validated to be a relative path or an https link.
 */
const MenuItem = model.define("menu_item", {
  id: model.id().primaryKey(),
  label: model.text(),
  url: model.text(),
  location: model.text().default("header"),
  group_label: model.text().nullable(),
  rank: model.number().default(0),
  is_active: model.boolean().default(true),
  open_in_new_tab: model.boolean().default(false),
})

export default MenuItem
