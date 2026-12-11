import { model } from "@medusajs/framework/utils"

/**
 * A wholesale enquiry from the public lead form ("Ajukan Kemitraan").
 *
 * Personal data is collected only with the explicit consent recorded in
 * consent_at + consent_text_version (UU PDP No. 27/2022). logs never contain
 * the form contents; only this table does.
 */
const B2bLead = model.define("b2b_lead", {
  id: model.id().primaryKey(),

  name: model.text(),
  company_name: model.text().nullable(),
  city: model.text().nullable(),
  province: model.text().nullable(),
  buyer_type: model.text().default("lainnya"),

  est_volume: model.text().nullable(),
  whatsapp: model.text(),
  email: model.text().nullable(),
  message: model.text().nullable(),

  source_page: model.text().nullable(),
  status: model.text().default("baru"),
  notes: model.text().nullable(),

  // UU PDP consent record
  consent_at: model.dateTime().nullable(),
  consent_text_version: model.text().nullable(),

  // Personal, expiring price-list download link
  price_list_token: model.text().nullable(),
  token_expires_at: model.dateTime().nullable(),
  download_count: model.number().default(0),

  // Campaign attribution
  utm_source: model.text().nullable(),
  utm_medium: model.text().nullable(),
  utm_campaign: model.text().nullable(),
})

export default B2bLead
