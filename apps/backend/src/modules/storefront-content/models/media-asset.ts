import { model } from "@medusajs/framework/utils"

/**
 * Media library entry: a photo or file uploaded through the admin. The file
 * itself lives on disk (apps/backend/static) and survives rebuilds; this row
 * only records where it is and what it is for (alt text, size, type).
 */
const MediaAsset = model.define("media_asset", {
  id: model.id().primaryKey(),
  url: model.text(),
  file_key: model.text().nullable(),
  filename: model.text().nullable(),
  alt_text: model.text().nullable(),
  /** Shop category this photo belongs to (e.g. "Kue Kering"), set from the
   * assistant's ?kategori= link or by hand. Nullable: older rows have none. */
  category: model.text().nullable(),
  mime_type: model.text().nullable(),
  size_bytes: model.number().nullable(),
  created_by: model.text().nullable(),
})

export default MediaAsset
