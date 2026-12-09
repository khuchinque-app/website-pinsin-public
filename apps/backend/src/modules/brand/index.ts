import { Module } from "@medusajs/framework/utils"
import BrandService from "./service"

export const BRAND_MODULE = "brand"

const BrandModule = Module(BRAND_MODULE, {
  service: BrandService,
})

export default BrandModule
