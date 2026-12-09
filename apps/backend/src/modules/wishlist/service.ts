import { MedusaService } from "@medusajs/framework/utils"
import WishlistItem from "./models/wishlist-item"

class WishlistService extends MedusaService({
  WishlistItem,
}) {}

export default WishlistService
