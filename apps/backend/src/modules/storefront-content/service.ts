import { MedusaService } from "@medusajs/framework/utils"
import Announcement from "./models/announcement"
import ContentPage from "./models/content-page"
import HeroSlide from "./models/hero-slide"
import MediaAsset from "./models/media-asset"
import MenuItem from "./models/menu-item"
import StorefrontSetting from "./models/storefront-setting"
import ThemeSetting from "./models/theme-setting"
import { sanitizeHtml } from "../../lib/sanitize"
import { THEME_DEFAULTS, themeToCssVariables } from "../../lib/theme"

export const STOREFRONT_SETTING_DEFAULTS = {
  id: "default",
  promo_title: "Promo Spesial",
  promo_text: "Cek penawaran terbaik sekarang",
  promo_cta_label: "Lihat Promo",
  promo_cta_url: "/products.html?promo=1",
  footer_note: null,
  trust_items: [
    { title: "Pengiriman Seluruh Indonesia", icon: "truck" },
    { title: "Produk Berkualitas", icon: "badge" },
    { title: "Harga Grosir", icon: "percent" },
    { title: "Pilihan Lengkap", icon: "box" },
  ] as unknown as Record<string, unknown>,
  is_closed: false,
  closed_message: null,
}

/** Fallback navigation, used until the owner saves their own menu. */
const DEFAULT_MENU = [
  { label: "Beranda", url: "/", rank: 0 },
  { label: "Semua Produk", url: "/products.html", rank: 1 },
  { label: "Kue Kering", url: "/products.html?kategori=Kue%20Kering", rank: 2 },
  { label: "Snack", url: "/products.html?kategori=Keripik%20%26%20Snack", rank: 3 },
  { label: "Hampers & Gift", url: "/products.html?kategori=Paket%20Hampers", rank: 4 },
  { label: "Brand", url: "/brands.html", rank: 5 },
  { label: "Promo", url: "/products.html?promo=1", rank: 6 },
  { label: "Tentang Kami", url: "/about.html", rank: 7 },
]

class StorefrontContentService extends MedusaService({
  Announcement,
  ContentPage,
  HeroSlide,
  MediaAsset,
  MenuItem,
  StorefrontSetting,
  ThemeSetting,
}) {
  async getSettings() {
    const [existing] = await this.listStorefrontSettings({ id: "default" })
    if (existing) return existing
    return this.createStorefrontSettings(STOREFRONT_SETTING_DEFAULTS)
  }

  async getTheme() {
    const [existing] = await this.listThemeSettings({ id: "default" })
    if (existing) return existing
    return this.createThemeSettings(THEME_DEFAULTS)
  }

  /** Everything the public storefront needs, in one payload. */
  async getPublicContent() {
    const [slides, announcements, settings, theme, menu, pages] =
      await Promise.all([
        this.listHeroSlides(
          { is_active: true },
          { order: { rank: "ASC" }, take: 10 }
        ),
        this.listAnnouncements(
          { is_active: true },
          { order: { rank: "ASC" }, take: 10 }
        ),
        this.getSettings(),
        this.getTheme(),
        this.listMenuItems(
          { is_active: true },
          { order: { rank: "ASC" }, take: 100 }
        ),
        this.listContentPages(
          { is_published: true, page_type: "halaman" },
          { order: { rank: "ASC" }, take: 100 }
        ),
      ])

    const header = menu.filter((item) => item.location !== "footer")
    const footer = menu.filter((item) => item.location === "footer")

    return {
      hero_slides: slides,
      announcements,
      promo: {
        title: settings.promo_title,
        text: settings.promo_text,
        cta_label: settings.promo_cta_label,
        cta_url: settings.promo_cta_url,
        image_url: settings.promo_image_url,
      },
      footer_note: settings.footer_note,
      trust_items: settings.trust_items ?? [],
      is_closed: Boolean(settings.is_closed),
      closed_message: settings.closed_message,
      theme: {
        logo_url: theme.logo_url,
        favicon_url: theme.favicon_url,
        font_key: theme.font_key,
        button_style: theme.button_style,
        css_variables: themeToCssVariables(theme),
      },
      menu: {
        header: header.length
          ? header.map((item) => ({
              label: item.label,
              url: item.url,
              open_in_new_tab: item.open_in_new_tab,
            }))
          : DEFAULT_MENU.map((item) => ({
              label: item.label,
              url: item.url,
              open_in_new_tab: false,
            })),
        footer: footer.map((item) => ({
          label: item.label,
          url: item.url,
          group_label: item.group_label,
          open_in_new_tab: item.open_in_new_tab,
        })),
      },
      // Only the fields a page listing needs; the body is fetched per page.
      pages: pages.map((page) => ({
        slug: page.slug,
        title: page.title,
        rank: page.rank,
      })),
    }
  }

  async getPublicPage(slug: string) {
    const [page] = await this.listContentPages({
      slug,
      is_published: true,
    })
    if (!page) return null
    return {
      ...page,
      // Sanitized again on the way out: rows written before a sanitiser
      // change (or by a future bug) still never reach a browser unescaped.
      body_html: sanitizeHtml(page.body_html),
    }
  }

  /** Published articles for Pusat Edukasi (drafts never leave the server). */
  async getPublicArticles() {
    const articles = await this.listContentPages(
      { is_published: true, page_type: "artikel" },
      { order: { published_at: "DESC" }, take: 100 }
    )
    return articles.map((article) => ({
      slug: article.slug,
      title: article.title,
      excerpt: article.excerpt,
      meta_title: article.meta_title,
      meta_description: article.meta_description,
      og_image_url: article.og_image_url,
      author_name: article.author_name,
      author_role: article.author_role,
      author_photo_url: article.author_photo_url,
      published_at: article.published_at,
      updated_at: article.updated_at,
      related_handles: article.related_handles,
    }))
  }

  async getPublicArticle(slug: string) {
    const [article] = await this.listContentPages({
      slug,
      is_published: true,
      page_type: "artikel",
    })
    if (!article) return null
    return {
      ...article,
      body_html: sanitizeHtml(article.body_html),
    }
  }
}

export default StorefrontContentService
