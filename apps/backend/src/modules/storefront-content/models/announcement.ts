import { model } from "@medusajs/framework/utils"

/** Item in the red utility bar at the very top of the storefront. */
const Announcement = model.define("announcement", {
  id: model.id().primaryKey(),
  text: model.text(),
  icon: model.text().nullable(),
  rank: model.number().default(0),
  is_active: model.boolean().default(true),
})

export default Announcement
