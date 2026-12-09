#!/usr/bin/env node
/**
 * Idempotent seed for the Indonesian boxed-snack store.
 *
 *   node scripts/seed.mjs
 *
 * Requires the Medusa backend to be running and these env vars:
 *   MEDUSA_BACKEND_URL (default http://127.0.0.1:9000)
 *   ADMIN_EMAIL / ADMIN_PASSWORD
 *
 * It creates/updates: store settings (IDR), Indonesia region, tax region,
 * sales channel + publishable key, stock location, shipping profile + options,
 * categories, collections and 8 dummy products ("[CONTOH]"), reseller/grosir
 * customer groups and tiered price lists, then stocks inventory.
 *
 * Everything is looked up before creation, so re-running it is safe.
 */
import zlib from "node:zlib"

const BASE = process.env.MEDUSA_BACKEND_URL || "http://127.0.0.1:9000"
const EMAIL = process.env.ADMIN_EMAIL
const PASSWORD = process.env.ADMIN_PASSWORD

if (!EMAIL || !PASSWORD) {
  console.error("ADMIN_EMAIL and ADMIN_PASSWORD are required.")
  process.exit(1)
}

let token = null

async function api(path, { method = "GET", body, form } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {}
  if (!form) headers["content-type"] = "application/json"

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: form ?? (body ? JSON.stringify(body) : undefined),
  })

  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text }
  }

  if (!response.ok) {
    throw new Error(
      `${method} ${path} → ${response.status}: ${text.slice(0, 500)}`
    )
  }
  return json
}

async function login() {
  const { token: jwt } = await api("/auth/user/emailpass", {
    method: "POST",
    body: { email: EMAIL, password: PASSWORD },
  })
  token = jwt
}

/* ------------------------------ PNG helper ------------------------------- */

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buffer) {
  let crc = -1
  for (const byte of buffer) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ byte) & 0xff]
  return (crc ^ -1) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeBuffer = Buffer.from(type, "ascii")
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])))
  return Buffer.concat([length, typeBuffer, data, crc])
}

/** Solid-colour square PNG — placeholder art until real photos arrive. */
function placeholderPng([r, g, b], size = 600) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // bit depth
  header[9] = 2 // colour type: RGB
  const raw = Buffer.alloc((size * 3 + 1) * size)
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < size; x++) {
      const px = row + 1 + x * 3
      raw[px] = r
      raw[px + 1] = g
      raw[px + 2] = b
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

async function uploadPlaceholder(name, rgb) {
  try {
    const form = new FormData()
    form.append(
      "files",
      new Blob([placeholderPng(rgb)], { type: "image/png" }),
      `${name}.png`
    )
    const result = await api("/admin/uploads", { method: "POST", form })
    return result.files?.[0]?.url ?? null
  } catch (error) {
    console.warn(`  ! upload failed for ${name}: ${error.message}`)
    return null
  }
}

/* -------------------------------- catalog -------------------------------- */

const CATEGORIES = [
  { name: "Kue Kering", handle: "kue-kering" },
  { name: "Keripik & Snack", handle: "keripik-snack" },
  { name: "Cokelat", handle: "cokelat" },
  { name: "Paket Hampers", handle: "paket-hampers" },
]

const COLLECTIONS = [
  { title: "Terlaris", handle: "terlaris" },
  { title: "Produk Baru", handle: "produk-baru" },
  { title: "Paket Lebaran/Natal", handle: "paket-lebaran-natal" },
  { title: "Featured", handle: "featured" },
]

const PRODUCTS = [
  {
    title: "[CONTOH] Nastar Premium",
    handle: "contoh-nastar-premium",
    category: "Kue Kering",
    collection: "Terlaris",
    description:
      "[CONTOH] Nastar dengan selai nanas asli, dikemas per box. Ganti dengan deskripsi produk asli.",
    color: [212, 160, 90],
    shelf_life_days: 30,
    variants: [
      { title: "Box isi 12 pack", sku: "NST-12", price: 85000, weight: 300, moq: 1 },
      { title: "Karton isi 48 pack", sku: "NST-48", price: 320000, weight: 1200, moq: 1 },
    ],
  },
  {
    title: "[CONTOH] Kastengel Keju",
    handle: "contoh-kastengel-keju",
    category: "Kue Kering",
    collection: "Terlaris",
    description:
      "[CONTOH] Kastengel dengan keju cheddar, renyah dan gurih. Dikemas per box.",
    color: [230, 200, 120],
    variants: [
      { title: "Box isi 12 pack", sku: "KSG-12", price: 90000, weight: 320, moq: 1 },
      { title: "Karton isi 48 pack", sku: "KSG-48", price: 345000, weight: 1280, moq: 1 },
    ],
  },
  {
    title: "[CONTOH] Putri Salju",
    handle: "contoh-putri-salju",
    category: "Kue Kering",
    collection: "Produk Baru",
    description: "[CONTOH] Kue putri salju bertabur gula halus.",
    color: [240, 235, 220],
    variants: [
      { title: "Box isi 12 pack", sku: "PSJ-12", price: 80000, weight: 280, moq: 1 },
      { title: "Karton isi 48 pack", sku: "PSJ-48", price: 300000, weight: 1120, moq: 1 },
    ],
  },
  {
    title: "[CONTOH] Keripik Pisang Pedas",
    handle: "contoh-keripik-pisang-pedas",
    category: "Keripik & Snack",
    collection: "Terlaris",
    description: "[CONTOH] Keripik pisang iris tipis dengan bumbu pedas.",
    color: [220, 170, 60],
    variants: [
      { title: "Box isi 12 pack", sku: "KPP-12", price: 60000, weight: 240, moq: 2 },
      { title: "Karton isi 48 pack", sku: "KPP-48", price: 220000, weight: 960, moq: 1 },
    ],
  },
  {
    title: "[CONTOH] Kerupuk Udang",
    handle: "contoh-kerupuk-udang",
    category: "Keripik & Snack",
    collection: "Produk Baru",
    description: "[CONTOH] Kerupuk udang mentah, siap goreng.",
    color: [235, 190, 150],
    variants: [
      { title: "Box isi 12 pack", sku: "KPU-12", price: 55000, weight: 500, moq: 1 },
      { title: "Karton isi 48 pack", sku: "KPU-48", price: 200000, weight: 2000, moq: 1 },
    ],
  },
  {
    title: "[CONTOH] Cokelat Kacang",
    handle: "contoh-cokelat-kacang",
    category: "Cokelat",
    collection: "Produk Baru",
    description: "[CONTOH] Cokelat kacang dengan kacang tanah sangrai.",
    color: [110, 70, 50],
    variants: [
      { title: "Box isi 12 pack", sku: "CKK-12", price: 95000, weight: 300, moq: 1 },
      { title: "Karton isi 48 pack", sku: "CKK-48", price: 360000, weight: 1200, moq: 1 },
    ],
  },
  {
    title: "[CONTOH] Brownies Kering",
    handle: "contoh-brownies-kering",
    category: "Cokelat",
    collection: "Terlaris",
    description: "[CONTOH] Brownies kering cokelat, tahan lama untuk oleh-oleh.",
    color: [90, 60, 45],
    variants: [
      { title: "Box isi 12 pack", sku: "BWN-12", price: 100000, weight: 340, moq: 1 },
      { title: "Karton isi 48 pack", sku: "BWN-48", price: 380000, weight: 1360, moq: 1 },
    ],
  },
  {
    title: "[CONTOH] Paket Hampers Lebaran",
    handle: "contoh-paket-hampers-lebaran",
    category: "Paket Hampers",
    collection: "Paket Lebaran/Natal",
    description:
      "[CONTOH] Paket hampers berisi 4 box kue kering pilihan, cocok untuk hadiah.",
    color: [150, 90, 70],
    variants: [
      { title: "Box isi 12 pack", sku: "HMP-12", price: 250000, weight: 1400, moq: 2 },
      { title: "Karton isi 48 pack", sku: "HMP-48", price: 900000, weight: 5600, moq: 1 },
    ],
  },
]

/* --------------------------------- main ---------------------------------- */

async function main() {
  await login()
  console.log("logged in")

  // ---- store -------------------------------------------------------------
  const { stores } = await api("/admin/stores")
  const store = stores[0]

  // ---- region ------------------------------------------------------------
  const { regions } = await api("/admin/regions?limit=100")
  let region = regions.find((candidate) => candidate.name === "Indonesia")
  if (!region) {
    const created = await api("/admin/regions", {
      method: "POST",
      body: {
        name: "Indonesia",
        currency_code: "idr",
        countries: ["id"],
        payment_providers: ["pp_system_default"],
        automatic_taxes: true,
        is_tax_inclusive: false,
        metadata: {
          note: "Batas waktu pembayaran & instruksi ada di /admin/payment-instructions",
        },
      },
    })
    region = created.region
    console.log("region created:", region.id)
  } else {
    console.log("region exists:", region.id)
  }

  // ---- tax region (no rates: owner must confirm PKP status) --------------
  try {
    const { tax_regions } = await api("/admin/tax-regions?limit=100")
    if (!tax_regions.some((candidate) => candidate.country_code === "id")) {
      const created = await api("/admin/tax-regions", {
        method: "POST",
        body: { country_code: "id", provider_id: "tp_system" },
      })
      console.log("tax region created:", created.tax_region?.id)
    } else {
      console.log("tax region exists for ID")
    }
  } catch (error) {
    console.warn("tax region:", error.message)
  }

  // ---- sales channel -----------------------------------------------------
  const { sales_channels: channels } = await api("/admin/sales-channels?limit=100")
  let channel = channels.find((candidate) => candidate.name === "Website")
  if (!channel) {
    const created = await api("/admin/sales-channels", {
      method: "POST",
      body: { name: "Website", description: "Toko online (frontend website)" },
    })
    channel = created.sales_channel
    console.log("sales channel created:", channel.id)
  } else {
    console.log("sales channel exists:", channel.id)
  }

  // ---- publishable api key ----------------------------------------------
  const { api_keys: apiKeys } = await api("/admin/api-keys?limit=100&type=publishable")
  let publishableKey = apiKeys.find((candidate) => candidate.title === "Website")
  if (!publishableKey) {
    const created = await api("/admin/api-keys", {
      method: "POST",
      body: { title: "Website", type: "publishable" },
    })
    publishableKey = created.api_key
    console.log("publishable key created:", publishableKey.token)
  } else {
    console.log("publishable key exists:", publishableKey.token)
  }
  try {
    await api(`/admin/api-keys/${publishableKey.id}/sales-channels`, {
      method: "POST",
      body: { add: [channel.id] },
    })
  } catch (error) {
    console.warn("publishable key ↔ sales channel:", error.message)
  }

  // ---- stock location ----------------------------------------------------
  const { stock_locations: locations } = await api("/admin/stock-locations?limit=100")
  let location = locations.find((candidate) => candidate.name === "Gudang Utama")
  if (!location) {
    const created = await api("/admin/stock-locations", {
      method: "POST",
      body: {
        name: "Gudang Utama",
        address: {
          address_1: "[ISI ALAMAT GUDANG]",
          city: "[ISI KOTA]",
          province: "[ISI PROVINSI]",
          postal_code: "[ISI KODE POS]",
          country_code: "id",
        },
      },
    })
    location = created.stock_location
    console.log("stock location created:", location.id)
  } else {
    console.log("stock location exists:", location.id)
  }

  try {
    await api(`/admin/stock-locations/${location.id}/sales-channels`, {
      method: "POST",
      body: { add: [channel.id] },
    })
  } catch (error) {
    console.warn("location ↔ sales channel:", error.message)
  }

  // ---- fulfillment set + service zone ------------------------------------
  let fulfillmentSetId = null
  const locationFulfillment = () =>
    api(
      `/admin/stock-locations/${location.id}?fields=*fulfillment_sets.service_zones`
    )

  try {
    let set = (await locationFulfillment()).stock_location?.fulfillment_sets?.[0]

    if (!set) {
      // Creates the fulfillment set and links it to the location. It answers
      // "already exists" when only the set survived a previous run.
      await api(`/admin/stock-locations/${location.id}/fulfillment-sets`, {
        method: "POST",
        body: { name: "Gudang Utama", type: "shipping" },
      }).catch(() => null)
      set = (await locationFulfillment()).stock_location?.fulfillment_sets?.[0]
    }

    fulfillmentSetId = set?.id ?? null

    if (fulfillmentSetId && !set.service_zones?.length) {
      await api(`/admin/fulfillment-sets/${fulfillmentSetId}/service-zones`, {
        method: "POST",
        body: {
          name: "Indonesia",
          geo_zones: [{ type: "country", country_code: "id" }],
        },
      }).catch((error) => console.warn("service zone:", error.message))
      console.log("service zone ensured")
    }
    console.log("fulfillment set:", fulfillmentSetId)
  } catch (error) {
    console.warn("fulfillment:", error.message)
  }

  // ---- shipping profile + options ---------------------------------------
  const { shipping_profiles: profiles } = await api("/admin/shipping-profiles?limit=100")
  let profile = profiles.find((candidate) => candidate.name === "Fragile / Makanan")
  if (!profile) {
    const created = await api("/admin/shipping-profiles", {
      method: "POST",
      body: { name: "Fragile / Makanan", type: "default" },
    })
    profile = created.shipping_profile
    console.log("shipping profile created:", profile.id)
  }

  let serviceZoneId = null
  try {
    const sets = (await locationFulfillment()).stock_location?.fulfillment_sets ?? []
    serviceZoneId =
      sets.flatMap((set) => set.service_zones ?? []).find(
        (zone) => zone.name === "Indonesia"
      )?.id ?? null
  } catch (error) {
    console.warn("service zone lookup:", error.message)
  }

  const { shipping_options: options } = await api("/admin/shipping-options?limit=100")
  const SHIPPING = [
    { name: "Ambil di gudang (pickup)", amount: 0, type: "pickup" },
    { name: "Reguler Jawa", amount: 15000, type: "standard" },
    { name: "Reguler luar Jawa", amount: 45000, type: "standard" },
  ]

  // Shipping options require a type (one of type/type_id).
  const { shipping_option_types: optionTypes } = await api(
    "/admin/shipping-option-types?limit=100"
  )
  const typeIds = {}
  for (const [code, label] of [
    ["standard", "Pengiriman Standar"],
    ["pickup", "Ambil di Gudang"],
  ]) {
    let existing = optionTypes.find((candidate) => candidate.code === code)
    if (!existing) {
      const created = await api("/admin/shipping-option-types", {
        method: "POST",
        body: { label, code },
      })
      existing = created.shipping_option_type
    }
    typeIds[code] = existing.id
  }

  if (serviceZoneId) {
    // The manual provider must be enabled for the location before options exist.
    await api(`/admin/stock-locations/${location.id}/fulfillment-providers`, {
      method: "POST",
      body: { add: ["manual_manual"] },
    }).catch((error) => console.warn("fulfillment provider:", error.message))

    for (const option of SHIPPING) {
      if (options.some((candidate) => candidate.name === option.name)) continue
      try {
        await api("/admin/shipping-options", {
          method: "POST",
          body: {
            name: option.name,
            service_zone_id: serviceZoneId,
            shipping_profile_id: profile.id,
            price_type: "flat",
            provider_id: "manual_manual",
            type_id: typeIds[option.type],
            prices: [{ currency_code: "idr", amount: option.amount }],
          },
        })
        console.log("shipping option created:", option.name)
      } catch (error) {
        console.warn(`shipping option "${option.name}":`, error.message)
      }
    }
  } else {
    console.warn("no service zone: shipping options skipped")
  }

  // ---- categories --------------------------------------------------------
  const { product_categories: categories } = await api(
    "/admin/product-categories?limit=100"
  )
  const categoryIds = {}
  for (const category of CATEGORIES) {
    let existing = categories.find((candidate) => candidate.handle === category.handle)
    if (!existing) {
      const created = await api("/admin/product-categories", {
        method: "POST",
        body: { name: category.name, handle: category.handle, is_active: true },
      })
      existing = created.product_category
      console.log("category created:", category.name)
    }
    categoryIds[category.name] = existing.id
  }

  // ---- collections -------------------------------------------------------
  const { collections } = await api("/admin/collections?limit=100")
  const collectionIds = {}
  for (const collection of COLLECTIONS) {
    let existing = collections.find((candidate) => candidate.handle === collection.handle)
    if (!existing) {
      const created = await api("/admin/collections", {
        method: "POST",
        body: { title: collection.title, handle: collection.handle },
      })
      existing = created.collection
      console.log("collection created:", collection.title)
    }
    collectionIds[collection.title] = existing.id
  }

  // ---- customer groups ---------------------------------------------------
  const { customer_groups: groups } = await api("/admin/customer-groups?limit=100")
  const groupIds = {}
  for (const name of ["Reseller", "Grosir"]) {
    let existing = groups.find((candidate) => candidate.name === name)
    if (!existing) {
      const created = await api("/admin/customer-groups", {
        method: "POST",
        body: { name },
      })
      existing = created.customer_group
      console.log("customer group created:", name)
    }
    groupIds[name] = existing.id
  }

  // ---- products ----------------------------------------------------------
  const handleToProduct = {}
  const { products: existingProducts } = await api("/admin/products?limit=200")
  for (const product of existingProducts) {
    handleToProduct[product.handle] = product
  }

  for (const [index, product] of PRODUCTS.entries()) {
    if (handleToProduct[product.handle]) {
      console.log("product exists:", product.title)
      continue
    }

    const image = await uploadPlaceholder(product.handle, product.color)

    const created = await api("/admin/products", {
      method: "POST",
      body: {
        title: product.title,
        handle: product.handle,
        description: product.description,
        status: "published",
        thumbnail: image,
        images: image ? [{ url: image }] : [],
        collection_id: collectionIds[product.collection] ?? null,
        categories: [{ id: categoryIds[product.category] }],
        sales_channels: [{ id: channel.id }],
        shipping_profile_id: profile.id,
        weight: product.variants[0].weight,
        origin_country: "id",
        metadata: {
          shelf_life_days: product.shelf_life_days ?? 30,
          storage: "[CONTOH] Simpan di tempat sejuk dan kering",
          ingredients: "[CONTOH] Ganti dengan komposisi asli",
          allergens: "[CONTOH] Mengandung gandum, telur, susu, kacang",
          halal_certificate: "",
          bpom_md: "",
          pirt: "",
          dummy: true,
        },
        options: [
          {
            title: "Ukuran Box",
            values: product.variants.map((variant) => variant.title),
          },
        ],
        variants: product.variants.map((variant) => ({
          title: variant.title,
          sku: variant.sku,
          manage_inventory: true,
          allow_backorder: false,
          weight: variant.weight,
          length: 20,
          width: 15,
          height: 8,
          options: { "Ukuran Box": variant.title },
          prices: [{ currency_code: "idr", amount: variant.price }],
          metadata: {
            moq: variant.moq,
            box_contents: variant.title,
            unit: "box",
          },
        })),
      },
    })

    handleToProduct[product.handle] = created.product
    console.log(`product created (${index + 1}/${PRODUCTS.length}):`, product.title)
  }

  // ---- inventory levels --------------------------------------------------
  const { inventory_items: inventoryItems } = await api(
    "/admin/inventory-items?limit=200"
  )
  for (const item of inventoryItems) {
    try {
      await api(`/admin/inventory-items/${item.id}/location-levels`, {
        method: "POST",
        body: { location_id: location.id, stocked_quantity: 50 },
      })
    } catch (error) {
      // Level already exists — fine.
      if (!String(error.message).includes("already exists")) {
        console.warn(`inventory level ${item.sku}:`, error.message)
      }
    }
  }
  console.log(`inventory levels ensured for ${inventoryItems.length} item(s)`)

  // ---- price lists (reseller / grosir tiers) ----------------------------
  const T = {
    Reseller: [
      { min_quantity: 5, max_quantity: 19, factor: 0.9 },
      { min_quantity: 20, max_quantity: null, factor: 0.85 },
    ],
    Grosir: [
      { min_quantity: 10, max_quantity: 49, factor: 0.85 },
      { min_quantity: 50, max_quantity: null, factor: 0.78 },
    ],
  }

  const { price_lists: priceLists } = await api("/admin/price-lists?limit=100")

  for (const [groupName, tiers] of Object.entries(T)) {
    if (priceLists.some((list) => list.title === `${groupName} — harga per box`)) {
      console.log("price list exists:", groupName)
      continue
    }

    const prices = []
    for (const product of PRODUCTS) {
      const created = handleToProduct[product.handle]
      if (!created) continue
      const { product: detailed } = await api(
        `/admin/products/${created.id}?fields=*variants`
      )
      for (const variant of detailed.variants) {
        const base = product.variants.find((candidate) => candidate.sku === variant.sku)
        if (!base) continue
        for (const tier of tiers) {
          prices.push({
            variant_id: variant.id,
            currency_code: "idr",
            amount: Math.round((base.price * tier.factor) / 500) * 500,
            min_quantity: tier.min_quantity,
            max_quantity: tier.max_quantity,
            // Admin price-list price rules take a single string value.
            rules: { "customer.groups.id": groupIds[groupName] },
          })
        }
      }
    }

    try {
      await api("/admin/price-lists", {
        method: "POST",
        body: {
          title: `${groupName} — harga per box`,
          description: `Harga khusus ${groupName} (bertiers)`,
          type: "override",
          status: "active",
          prices,
        },
      })
      console.log("price list created:", groupName, `(${prices.length} prices)`)
    } catch (error) {
      console.warn(`price list ${groupName}:`, error.message)
    }
  }

  // ---- store settings ----------------------------------------------------
  try {
    await api(`/admin/stores/${store.id}`, {
      method: "POST",
      body: {
        name: "Toko Kue & Snack [CONTOH]",
        supported_currencies: [{ currency_code: "idr", is_default: true }],
        default_region_id: region.id,
        default_sales_channel_id: channel.id,
        default_location_id: location.id,
      },
    })
    console.log("store updated to IDR")
  } catch (error) {
    console.warn("store update:", error.message)
  }

  // ---- brands ------------------------------------------------------------
  const BRANDS = [
    {
      name: "PINSIN",
      slug: "pinsin",
      description: "Produk kue kering PINSIN sejak 1985.",
      rank: 0,
    },
    {
      name: "Sarikaya",
      slug: "sarikaya",
      description: "Kue basah dan kering Sarikaya.",
      rank: 1,
    },
    {
      name: "Kacang Medan",
      slug: "kacang-medan",
      description: "Snack kacang khas Medan.",
      rank: 2,
    },
    {
      name: "Aneka Rasa",
      slug: "aneka-rasa",
      description: "Keripik dan snack aneka rasa.",
      rank: 3,
    },
  ]

  const { brands: existingBrands } = await api("/admin/brands")
  const brandIds = {}
  for (const brand of BRANDS) {
    let existing = existingBrands.find((candidate) => candidate.slug === brand.slug)
    if (!existing) {
      const created = await api("/admin/brands", {
        method: "POST",
        body: brand,
      })
      existing = created.brand
      console.log("brand created:", brand.name)
    }
    brandIds[brand.slug] = existing.id
  }

  // Give each dummy product a brand (by category).
  const brandFor = {
    "Kue Kering": "pinsin",
    "Keripik & Snack": "aneka-rasa",
    Cokelat: "sarikaya",
    "Paket Hampers": "pinsin",
  }
  for (const product of PRODUCTS) {
    const created = handleToProduct[product.handle]
    if (!created) continue
    const slug = brandFor[product.category]
    if (!slug) continue
    try {
      await api(`/admin/products/${created.id}/brand`, {
        method: "POST",
        body: { brand_id: brandIds[slug] },
      })
    } catch (error) {
      console.warn(`brand link ${product.handle}:`, error.message)
    }
  }

  // ---- storefront content ------------------------------------------------
  const { hero_slides: existingSlides } = await api("/admin/storefront-content")

  const SLIDES = [
    {
      title: "Distributor Kue Kering",
      subtitle: "Grosir & Eceran — Sejak 1985",
      eyebrow: "PINSIN SNACK",
      badge: "Sejak 1985",
      cta_label: "Belanja Sekarang",
      cta_url: "products.html",
      image_url: null,
      rank: 0,
    },
    {
      title: "Hampers & Gift",
      subtitle:
        "Paket kue kering cantik untuk Lebaran, Natal, dan hadiah kantor.",
      eyebrow: "PAKET HADIAH",
      badge: "Siap Kirim",
      cta_label: "Lihat Paket",
      cta_url: "products.html?kategori=Paket%20Hampers",
      image_url: null,
      rank: 1,
    },
    {
      title: "Snack Aneka Rasa",
      subtitle: "Keripik, kerupuk, dan camilan untuk stok warung.",
      eyebrow: "SNACK",
      badge: "Harga Grosir",
      cta_label: "Lihat Snack",
      cta_url: "products.html?kategori=Keripik%20%26%20Snack",
      image_url: null,
      rank: 2,
    },
  ]

  if (!existingSlides.length) {
    for (const slide of SLIDES) {
      await api("/admin/storefront-content/slides", {
        method: "POST",
        body: slide,
      })
    }
    console.log("hero slides created:", SLIDES.length)
  }

  try {
    await api("/admin/storefront-content", {
      method: "POST",
      body: {
        promo_title: "Promo Spesial",
        promo_text: "Cek Penawaran Terbaik Sekarang",
        promo_cta_label: "Lihat Promo",
        promo_cta_url: "products.html?promo=1",
        footer_note: "Distributor kue kering • Grosir & Eceran • Sejak 1985",
        trust_items: [
          { title: "Pengiriman Seluruh Indonesia", icon: "truck" },
          { title: "Produk Berkualitas", icon: "badge" },
          { title: "Harga Grosir", icon: "percent" },
          { title: "Pilihan Lengkap", icon: "box" },
        ],
      },
    })
    console.log("promo settings updated")
  } catch (error) {
    console.warn("storefront settings:", error.message)
  }

  console.log("\n--- SEED SUMMARY ---")
  console.log("region:", region.id)
  console.log("publishable key:", publishableKey.token)
  console.log("sales channel:", channel.id)
  console.log("stock location:", location.id)
  console.log("categories:", Object.keys(categoryIds).join(", "))
  console.log("collections:", Object.keys(collectionIds).join(", "))
  console.log("customer groups:", Object.keys(groupIds).join(", "))
  console.log("done")
}

main().catch((error) => {
  console.error("SEED FAILED:", error.message)
  process.exit(1)
})
