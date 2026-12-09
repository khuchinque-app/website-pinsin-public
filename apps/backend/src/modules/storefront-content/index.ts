import { Module } from "@medusajs/framework/utils"
import StorefrontContentService from "./service"

export const STOREFRONT_CONTENT_MODULE = "storefront_content"

export default Module(STOREFRONT_CONTENT_MODULE, {
  service: StorefrontContentService,
})
