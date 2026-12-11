import { Module } from "@medusajs/framework/utils"
import B2bLeadService from "./service"

export { LEAD_STATUSES, BUYER_TYPES } from "./service"

export const B2B_LEAD_MODULE = "b2b_lead"

export default Module(B2B_LEAD_MODULE, {
  service: B2bLeadService,
})
