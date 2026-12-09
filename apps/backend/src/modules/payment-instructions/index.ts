import { Module } from "@medusajs/framework/utils"
import PaymentInstructionsService from "./service"

export const PAYMENT_INSTRUCTIONS_MODULE = "payment_instructions"

export default Module(PAYMENT_INSTRUCTIONS_MODULE, {
  service: PaymentInstructionsService,
})
