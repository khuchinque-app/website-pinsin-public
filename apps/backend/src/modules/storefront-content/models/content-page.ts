import { model } from "@medusajs/framework/utils"

/**
 * A text page of the shop (Tentang Kami, FAQ, Pengiriman, Pengembalian,
 * Syarat, Privasi, Reseller). The body is sanitized HTML on save and again on
 * render. Draft pages (is_published = false) are never returned by the public
 * store endpoint.
 */
const ContentPage = model.define("content_page", {
  id: model.id().primaryKey(),
  slug: model.text().unique(),
  title: model.text(),
  body_html: model.text().default(""),
  meta_title: model.text().nullable(),
  meta_description: model.text().nullable(),
  is_published: model.boolean().default(false),
  rank: model.number().default(0),
  updated_by: model.text().nullable(),

  // "halaman" (info page) or "artikel" (Pusat Edukasi article).
  page_type: model.text().default("halaman"),
  excerpt: model.text().nullable(),
  author_name: model.text().nullable(),
  author_role: model.text().nullable(),
  author_photo_url: model.text().nullable(),
  og_image_url: model.text().nullable(),
  canonical_url: model.text().nullable(),
  published_at: model.dateTime().nullable(),
  related_handles: model.json().nullable(),
})

export default ContentPage
