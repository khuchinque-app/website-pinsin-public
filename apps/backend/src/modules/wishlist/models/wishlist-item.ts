import { model } from "@medusajs/framework/utils"

/**
 * Customer wishlist ("Wishlist" in the header). Rows are scoped to the logged-in
 * customer; guests never see another customer's list.
 */
const WishlistItem = model.define("wishlist_item", {
  id: model.id().primaryKey(),
  customer_id: model.text(),
  product_id: model.text(),
  variant_id: model.text().nullable(),
})

export default WishlistItem
