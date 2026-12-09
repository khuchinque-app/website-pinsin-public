import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { WISHLIST_MODULE } from "../../../../modules/wishlist"
import type WishlistService from "../../../../modules/wishlist/service"

/** DELETE /store/wishlist/:id — only the owner's own row can be removed. */
export async function DELETE(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const customerId = req.auth_context?.actor_id
  const service: WishlistService = req.scope.resolve(WISHLIST_MODULE)

  const [item] = await service.listWishlistItems({
    id: req.params.id,
    customer_id: customerId,
  })

  if (!item) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "Item wishlist tidak ditemukan."
    )
  }

  await service.deleteWishlistItems(item.id)
  res.json({ id: item.id, deleted: true })
}
