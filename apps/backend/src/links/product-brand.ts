import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import BrandModule from "../modules/brand"

/**
 * One product has at most one brand. Created via the Admin API route
 * POST /admin/products/:id/brand.
 */
export default defineLink(
  {
    linkable: ProductModule.linkable.product,
    isList: false,
  },
  BrandModule.linkable.brand
)
