import type { Area } from "../lib/permissions"

/**
 * The ONLY list of places the assistant may send a staff member.
 *
 * The model never supplies a URL. It may only name one of these keys; the
 * backend turns the key into a path. Anything not in this table is rejected.
 * `tests/assistant-routes.test.mjs` fails when a custom admin screen is missing
 * from this list.
 */
export type AssistantRoute = {
  key: string
  path: string
  label: string
  area: Area
  /** Words (Indonesian and English) that point at this screen. */
  synonyms: string[]
  /** Query parameters the screen understands, if any. */
  params?: string[]
}

export const ASSISTANT_ROUTES: AssistantRoute[] = [
  {
    key: "dashboard",
    path: "/app",
    label: "Beranda",
    area: "content",
    synonyms: ["beranda", "dashboard", "home", "awal", "halaman utama"],
  },
  {
    key: "media",
    path: "/app/media",
    label: "Foto & Media",
    area: "content",
    synonyms: [
      "media",
      "foto",
      "gambar",
      "upload",
      "unggah",
      "galeri",
      "image",
      "picture",
      "photo",
      "library",
      "foto & media",
      "media foto",
      "foto media",
      "media / foto",
    ],
    params: ["kategori"],
  },
  {
    key: "banner",
    path: "/app/banner",
    label: "Banner Utama",
    area: "content",
    synonyms: [
      "banner",
      "spanduk",
      "slider",
      "carousel",
      "promo banner",
      "banner utama",
      "banner beranda",
    ],
  },
  {
    key: "halaman",
    path: "/app/halaman",
    label: "Halaman Info",
    area: "content",
    synonyms: [
      "halaman",
      "page",
      "pages",
      "artikel",
      "tentang kami",
      "about",
      "halaman info",
    ],
    params: ["slug"],
  },
  {
    key: "pusat-edukasi",
    path: "/app/pusat-edukasi",
    label: "Pusat Edukasi",
    area: "content",
    synonyms: [
      "pusat edukasi",
      "edukasi",
      "artikel",
      "blog",
      "panduan",
      "seo artikel",
      "tulis artikel",
    ],
    params: ["id"],
  },
  {
    key: "prospek-b2b",
    path: "/app/prospek-b2b",
    label: "Prospek B2B",
    area: "orders",
    synonyms: [
      "prospek",
      "prospek b2b",
      "leads",
      "lead",
      "calon mitra",
      "permintaan harga grosir",
      "formulir kemitraan",
    ],
  },
  {
    key: "profil-bisnis",
    path: "/app/profil-bisnis",
    label: "Profil Bisnis & Legalitas",
    area: "settings",
    synonyms: [
      "profil bisnis",
      "profil bisnis & legalitas",
      "legalitas",
      "halal",
      "pirt",
      "p-irt",
      "bpom",
      "alamat toko",
      "jam buka",
      "google business",
      "search console",
      "mode indeks",
      "indeks google",
    ],
  },
  {
    key: "menu",
    path: "/app/menu",
    label: "Menu Website",
    area: "content",
    synonyms: [
      "menu",
      "navigasi",
      "navigation",
      "menu atas",
      "header menu",
      "menu website",
      "menu & footer",
      "footer",
    ],
  },
  {
    key: "tampilan",
    path: "/app/tampilan",
    label: "Tampilan Toko",
    area: "content",
    synonyms: [
      "tampilan",
      "tema",
      "theme",
      "warna",
      "logo",
      "desain",
      "appearance",
      "tampilan toko",
      "tampilan & tema",
    ],
  },
  {
    key: "toko",
    path: "/app/toko",
    label: "Status Toko",
    area: "content",
    synonyms: [
      "toko",
      "store",
      "tutup toko",
      "buka toko",
      "jam operasional",
      "status toko",
      "toko buka/tutup",
      "toko buka tutup",
    ],
  },
  {
    key: "kontak",
    path: "/app/kontak",
    label: "Kontak & WhatsApp",
    area: "content",
    synonyms: ["kontak", "contact", "whatsapp", "wa", "telepon", "nomor hp"],
  },
  {
    key: "unggulan",
    path: "/app/unggulan",
    label: "Produk Unggulan",
    area: "content",
    synonyms: ["unggulan", "highlight", "produk unggulan", "featured"],
  },
  {
    key: "riwayat",
    path: "/app/riwayat",
    label: "Ringkasan & Riwayat",
    area: "audit",
    synonyms: [
      "riwayat",
      "audit",
      "log",
      "history",
      "jejak",
      "perubahan",
      "ringkasan",
      "ringkasan & riwayat",
      "riwayat & ringkasan",
    ],
  },
  {
    key: "orders",
    path: "/app/orders",
    label: "Pesanan",
    area: "orders",
    synonyms: ["pesanan", "order", "orders", "transaksi", "pembelian", "checkout"],
  },
  {
    key: "products",
    path: "/app/products",
    label: "Produk",
    area: "catalog",
    synonyms: ["produk", "product", "barang", "katalog", "catalog", "item"],
    params: ["id", "handle"],
  },
  {
    key: "categories",
    path: "/app/categories",
    label: "Kategori",
    area: "catalog",
    synonyms: ["kategori", "category", "categories", "jenis produk"],
  },
  {
    key: "collections",
    path: "/app/collections",
    label: "Koleksi",
    area: "catalog",
    synonyms: ["koleksi", "collection", "collections"],
  },
  {
    key: "inventory",
    path: "/app/inventory",
    label: "Stok",
    area: "catalog",
    synonyms: ["stok", "stock", "inventory", "persediaan", "gudang"],
  },
  {
    key: "price-lists",
    path: "/app/price-lists",
    label: "Daftar Harga",
    area: "catalog",
    synonyms: ["harga", "price", "price list", "daftar harga", "diskon harga"],
  },
  {
    key: "promotions",
    path: "/app/promotions",
    label: "Promo",
    area: "catalog",
    synonyms: ["promosi", "promo", "voucher", "kupon", "diskon", "discount"],
  },
  {
    key: "customers",
    path: "/app/customers",
    label: "Pelanggan",
    area: "orders",
    synonyms: ["pelanggan", "customer", "customers", "pembeli", "akun pelanggan"],
  },
  {
    key: "customer-groups",
    path: "/app/customer-groups",
    label: "Grup Pelanggan",
    area: "orders",
    synonyms: ["grup pelanggan", "customer group", "reseller", "grosir", "retail"],
  },
  {
    key: "settings-users",
    path: "/app/settings/users",
    label: "Pengguna",
    area: "settings",
    synonyms: [
      "pengguna",
      "user",
      "users",
      "anggota",
      "staff",
      "staf",
      "peran",
      "role",
      "akses",
    ],
  },
  {
    key: "settings-anggota",
    path: "/app/settings/anggota",
    label: "Tim & Hak Akses",
    area: "settings",
    synonyms: [
      "anggota",
      "member",
      "members",
      "tambah staf",
      "kelola peran",
      "tim",
      "tim & hak akses",
      "anggota & peran",
      "hak akses",
    ],
  },
  {
    key: "settings-store",
    path: "/app/settings/store",
    label: "Pengaturan Toko (Medusa)",
    area: "settings",
    synonyms: ["pengaturan toko", "store settings", "mata uang", "currency"],
  },
  {
    key: "settings-regions",
    path: "/app/settings/regions",
    label: "Wilayah",
    area: "settings",
    synonyms: ["wilayah", "region", "regions", "ongkir", "pengiriman"],
  },
  {
    key: "settings-locations",
    path: "/app/settings/locations",
    label: "Lokasi Stok",
    area: "settings",
    synonyms: ["lokasi", "location", "locations", "gudang stok"],
  },
  {
    key: "settings-sales-channels",
    path: "/app/settings/sales-channels",
    label: "Saluran Penjualan",
    area: "settings",
    synonyms: ["saluran penjualan", "sales channel", "channel"],
  },
  {
    key: "settings-return-reasons",
    path: "/app/settings/return-reasons",
    label: "Alasan Pengembalian",
    area: "settings",
    synonyms: ["alasan pengembalian", "return reason", "retur"],
  },
  {
    key: "profile",
    path: "/app/profile",
    label: "Profil Saya",
    area: "content",
    synonyms: ["profil", "profile", "akun saya", "password saya", "ganti password"],
  },
]

export const ROUTE_BY_KEY = new Map(ASSISTANT_ROUTES.map((route) => [route.key, route]))

export function isKnownRouteKey(key: unknown): key is string {
  return typeof key === "string" && ROUTE_BY_KEY.has(key)
}

/**
 * Storefront URL -> admin screen. The shop is a static site, so a link the
 * owner pastes is a page on pinsin.io; the assistant turns it into the screen
 * where that content is edited.
 */
export type StorefrontTarget = {
  /** Matches the pathname of the pasted URL. */
  pathname: RegExp
  /** What the page is about, used to pick the screen when no verb is given. */
  intent: string
  routeKey: string
  /** Maps storefront query params to admin route params. */
  params?: (search: URLSearchParams) => Record<string, string>
}

export const STOREFRONT_TARGETS: StorefrontTarget[] = [
  {
    pathname: /^\/products\.html$/i,
    intent: "media",
    routeKey: "media",
    params: (search): Record<string, string> => {
      const kategori = search.get("kategori") || search.get("category")
      return kategori ? { kategori } : {}
    },
  },
  {
    pathname: /^\/product\.html$/i,
    intent: "product",
    routeKey: "products",
    params: (search): Record<string, string> => {
      const id = search.get("id")
      const handle = search.get("handle")
      if (id) {
        return { id }
      }
      return handle ? { handle } : {}
    },
  },
  {
    pathname: /^\/page\.html$/i,
    intent: "page",
    routeKey: "halaman",
    params: (search): Record<string, string> => {
      const slug = search.get("slug")
      return slug ? { slug } : {}
    },
  },
  {
    pathname: /^\/(index\.html)?$/i,
    intent: "home",
    routeKey: "tampilan",
  },
  {
    pathname: /^\/(cart|checkout|confirmation)\.html$/i,
    intent: "order",
    routeKey: "orders",
  },
  {
    pathname: /^\/(login|account)\.html$/i,
    intent: "customer",
    routeKey: "customers",
  },
  {
    pathname: /^\/brands\.html$/i,
    intent: "brand",
    routeKey: "products",
  },
  {
    pathname: /^\/about\.html$/i,
    intent: "page",
    routeKey: "halaman",
  },
]

/** The catalog as plain text for the model prompt. */
export function catalogForPrompt(): string {
  return ASSISTANT_ROUTES.map(
    (route) => `- ${route.key} | ${route.label} | ${route.synonyms.join(", ")}`
  ).join("\n")
}
