#!/usr/bin/env node
/**
 * PINSIN SNACK — static pre-renderer.
 *
 * Reads the live Medusa Store API and writes complete, crawlable HTML pages
 * into frontends/static. No framework, no build step: nginx keeps serving the
 * folder directly, so the shop stays up even if this script fails.
 *
 * Usage:
 *   node scripts/generate-site.cjs          (incremental-friendly full run)
 *   node scripts/generate-site.cjs --all    (same; explicit)
 *
 * Rules:
 *   - Only real data. A missing field is omitted, never replaced by a guess.
 *   - [CONTOH] products and empty categories are skipped.
 *   - Every write is atomic (temp file in the same folder, then rename).
 *   - Media URLs point at the public host when /media/ is deployed, else admin.
 */

const fs = require("node:fs")
const path = require("node:path")

const ROOT = path.resolve(__dirname, "..")
const OUT = path.join(ROOT, "frontends", "static")
const CONFIG_FILE = path.join(OUT, "config.js")
const API = process.env.SITE_API_BASE || "http://127.0.0.1:9000"
const SITE_URL = "https://pinsin.io"
const LOCK_FILE = "/tmp/pinsin-generate-site.lock"

let config = null

/* ------------------------------- utilities ------------------------------- */

const escapeHtml = (value) =>
  String(value == null ? "" : value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character])

const stripControl = (value) =>
  String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]/g, " ")

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")

const idr = (amount) =>
  "Rp " + Math.round(Number(amount || 0)).toLocaleString("id-ID")

const isSample = (product) => /\[CONTOH\]/i.test(String(product.title || ""))

function readConfig() {
  const source = fs.readFileSync(CONFIG_FILE, "utf8")
  const key = /PUBLISHABLE_KEY:\s*"([^"]+)"/.exec(source)
  if (!key) throw new Error("PUBLISHABLE_KEY not found in frontends/static/config.js")
  return { publishableKey: key[1] }
}

async function api(pathname) {
  const response = await fetch(API + pathname, {
    headers: { "x-publishable-api-key": config.publishableKey },
  })
  if (!response.ok) {
    throw new Error(`GET ${pathname} -> ${response.status}`)
  }
  return response.json()
}

function writeAtomic(relativePath, content) {
  const target = path.join(OUT, relativePath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const temp = path.join(
    path.dirname(target),
    `.${path.basename(target)}.${process.pid}.tmp`
  )
  fs.writeFileSync(temp, content)
  fs.renameSync(temp, target)
}

function jsonLd(value) {
  return `<script type="application/ld+json">${JSON.stringify(value).replace(/</g, "\\u003c")}</script>`
}

/* ------------------------------- media ----------------------------------- */

let MEDIA_BASE = null

async function resolveMediaBase(samplePath) {
  if (MEDIA_BASE) return MEDIA_BASE
  const name = samplePath ? path.basename(String(samplePath).split("?")[0]) : ""
  if (name) {
    try {
      const response = await fetch(`${SITE_URL}/media/${encodeURIComponent(name)}`, {
        method: "HEAD",
      })
      if (response.ok) {
        MEDIA_BASE = `${SITE_URL}/media`
        return MEDIA_BASE
      }
    } catch {
      /* fall through */
    }
  }
  MEDIA_BASE = "https://admin.pinsin.io/static"
  return MEDIA_BASE
}

async function mediaUrl(value) {
  if (!value) return null
  const base = await resolveMediaBase(value)
  let name = String(value).split("?")[0]
  const slash = name.lastIndexOf("/")
  if (slash >= 0) name = name.slice(slash + 1)
  if (!name) return null
  try {
    name = decodeURIComponent(name)
  } catch {
    /* keep the raw name when it is not valid percent-encoding */
  }
  return `${base}/${encodeURIComponent(name)}`
}

/* --------------------------- image variants ------------------------------ */

// Responsive WebP variants are written into the persistent uploads folder
// (apps/backend/static/opt), which the backend serves at /static/opt/... and
// the public host proxies at /media/opt/... . The originals are never touched.
const OPT_DIR = path.join(ROOT, "apps", "backend", "static", "opt")
let sharpLib = null
let sharpChecked = false

function loadSharp() {
  if (sharpChecked) return sharpLib
  sharpChecked = true
  const candidates = [
    path.join(ROOT, "apps", "backend", "node_modules", "sharp"),
    "sharp",
  ]
  for (const candidate of candidates) {
    try {
      sharpLib = require(candidate)
      break
    } catch {
      /* try the next location */
    }
  }
  if (!sharpLib) {
    console.warn("[generate-site] sharp not available; using original images")
  }
  return sharpLib
}

const imageCache = new Map()

/**
 * Returns { src, srcset, sizes, width, height }. Falls back to the original
 * URL when sharp is missing or the download fails, so a broken optimizer can
 * never remove an image from a page.
 */
async function optimizeImage(url, widths, sizes) {
  if (!url) return null
  const cacheKey = `${url}|${widths.join(",")}`
  if (imageCache.has(cacheKey)) return imageCache.get(cacheKey)

  const result = { src: url, srcset: null, sizes, width: null, height: null }
  const sharp = loadSharp()
  if (sharp && /^https?:\/\//.test(url)) {
    try {
      const response = await fetch(url)
      if (response.ok) {
        const buffer = Buffer.from(await response.arrayBuffer())
        const metadata = await sharp(buffer).metadata()
        const originalWidth = Number(metadata.width || 0)
        const chosen = widths.filter((width) => width <= originalWidth)
        if (!chosen.length) chosen.push(originalWidth || widths[0])

        fs.mkdirSync(OPT_DIR, { recursive: true })
        const base = path
          .basename(String(url).split("?")[0])
          .replace(/\.[a-z0-9]+$/i, "")
          .replace(/[^a-zA-Z0-9._-]/g, "-")

        const urls = []
        for (const width of chosen) {
          const file = `${base}-${width}.webp`
          const target = path.join(OPT_DIR, file)
          if (!fs.existsSync(target)) {
            await sharp(buffer)
              .rotate()
              .resize({ width, withoutEnlargement: true })
              .webp({ quality: 78 })
              .toFile(target)
          }
          urls.push(`${MEDIA_BASE}/opt/${encodeURIComponent(file)}`)
        }

        const largest = chosen[chosen.length - 1]
        result.srcset = urls.join(", ")
        result.src = urls[Math.min(1, urls.length - 1)]
        result.width = largest
        result.height =
          metadata.height && originalWidth
            ? Math.round((metadata.height / originalWidth) * largest)
            : null
      }
    } catch (error) {
      console.warn(
        `[generate-site] image optimize failed (${url.split("?")[0]}): ${error.message}`
      )
    }
  }

  imageCache.set(cacheKey, result)
  return result
}

function imgAttrs(image, fallbackWidth, fallbackHeight) {
  const width = image.width || fallbackWidth
  const height = image.height || fallbackHeight
  return `src="${escapeHtml(image.src)}" srcset="${escapeHtml(
    image.srcset || image.src
  )}" sizes="${escapeHtml(image.sizes || "100vw")}" width="${width}" height="${height}"`
}

/* ------------------------------- layout ---------------------------------- */

function pageShell({
  title,
  description,
  canonical,
  body,
  indexable,
  ogImage,
  ogType = "website",
  jsonLdScripts = "",
  active = "",
  verification = null,
  preloadImage = null,
  extraHead = "",
}) {
  const robots = indexable ? "index, follow" : "noindex, nofollow"
  const image = ogImage
    ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />`
    : ""
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="${robots}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:site_name" content="PINSIN SNACK" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    ${image}
    <meta name="twitter:card" content="summary_large_image" />
    ${
      preloadImage && preloadImage.src
        ? `<link rel="preload" as="image" href="${escapeHtml(
            preloadImage.src
          )}"${
            preloadImage.srcset
              ? ` imagesrcset="${escapeHtml(preloadImage.srcset)}"`
              : ""
          } imagesizes="${escapeHtml(
            preloadImage.sizes || "100vw"
          )}" fetchpriority="high" />`
        : ""
    }
    <link rel="icon" href="/assets/logo-pinsin.jpg" />
    <link rel="stylesheet" href="/assets/styles.css" />
    <base href="/" />
    ${verification ? `<meta name="google-site-verification" content="${escapeHtml(verification)}" />` : ""}
    ${extraHead}
    ${jsonLdScripts}
  </head>
  <body>
    <header id="site-header"></header>
    ${body}
    <footer id="site-footer" class="site"></footer>
    <script src="/config.js"></script>
    <script src="/assets/app.js"></script>
    <script>
      if (window.Pinsin) {
        window.Pinsin.initPage(${JSON.stringify(active)}).catch(function () {})
      }
    </script>
  </body>
</html>
`.replace(/[ \t]+$/gm, "")
}

const crumbs = (items) =>
  `<nav class="crumbs" aria-label="Breadcrumb">${items
    .map((item, index) =>
      item.url
        ? `<a href="${escapeHtml(item.url)}">${escapeHtml(item.label)}</a>`
        : `<span aria-current="page">${escapeHtml(item.label)}</span>`
    )
    .join(" / ")}</nav>`

const breadcrumbLd = (items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map((item, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: item.label,
    ...(item.url ? { item: SITE_URL + item.url } : {}),
  })),
})

const productCard = (product) => {
  const price = publicPrice(product)
  const image = product.thumbImg
  return `<a class="card" href="${escapeHtml(product.url)}">
    <div class="media">${
      image
        ? `<img ${imgAttrs(image, 400, 400)} alt="${escapeHtml(
            product.title
          )}" loading="lazy" />`
        : ""
    }</div>
    <div class="body">
      <h3>${escapeHtml(product.title)}</h3>
      <div class="price">${price ? idr(price) : "Harga grosir"} <small>/ box</small></div>
      <div class="moq">${product.variants.length} pilihan kemasan</div>
    </div>
  </a>`
}

function publicPrice(product) {
  const amounts = (product.variants || [])
    .map((variant) => Number(variant.calculated_price?.calculated_amount))
    .filter((amount) => Number.isFinite(amount) && amount > 0)
  return amounts.length ? Math.min(...amounts) : null
}

/* ------------------------------- data load ------------------------------- */

async function loadData() {
  const content = await api("/store/storefront-content")
  const profile = (await api("/store/business-profile")).profile
  const regions = (await api("/store/regions")).regions || []
  const region = regions.find((item) => item.currency_code === "idr") || regions[0]
  if (!region) throw new Error("No region available in the Store API")

  const categories = (await api("/store/product-categories?limit=100")).product_categories || []
  const productsResponse = await api(
    `/store/products?limit=200&region_id=${encodeURIComponent(region.id)}&fields=*categories,*variants,*variants.options,*variants.metadata,*metadata,*images,*collection`
  )
  const rawProducts = productsResponse.products || []
  const brands = (await api("/store/brands")).brands || []
  const articles = (await api("/store/articles")).articles || []

  const products = []
  for (const product of rawProducts) {
    if (isSample(product)) continue
    const thumbnailUrl = await mediaUrl(product.thumbnail)
    const images = []
    for (const image of product.images || []) {
      const url = await mediaUrl(image.url)
      if (!url) continue
      images.push({
        url,
        alt: image.alt || product.title,
        img: await optimizeImage(url, [480, 960], "(max-width: 860px) 100vw, 480px"),
      })
    }
    products.push({
      ...product,
      url: `/katalog-grosir/${product.handle}/`,
      thumbnailUrl,
      thumbImg: await optimizeImage(
        thumbnailUrl,
        [320, 640],
        "(max-width: 640px) 50vw, 300px"
      ),
      images,
      variants: product.variants || [],
      categories: product.categories || [],
    })
  }

  // Pages with their bodies (list endpoint only returns slug/title).
  const pages = []
  for (const summary of content.pages || []) {
    try {
      const page = (await api(`/store/pages/${encodeURIComponent(summary.slug)}`)).page
      if (page) pages.push(page)
    } catch {
      /* a page removed between calls: skip it */
    }
  }

  // Brand pages: products linked to each brand.
  for (const brand of brands) {
    try {
      const result = await api(
        `/store/brands/${encodeURIComponent(brand.slug)}/products`
      )
      brand.products = (result.products || []).filter((product) => !isSample(product))
    } catch {
      brand.products = []
    }
  }

  return { content, profile, products, categories, brands, pages, articles, region }
}

/* ------------------------------- pages ----------------------------------- */

function indexableNow(profile) {
  return Boolean(profile.indexing_enabled)
}

function trustItems(profile, productCount) {
  const items = []
  if (profile.founding_year) items.push(`Sejak ${profile.founding_year}`)
  items.push("Grosir & eceran")
  if (profile.claims.pengiriman_nasional) items.push("Pengiriman ke seluruh Indonesia")
  if (productCount) items.push(`${productCount} produk pilihan`)
  if (profile.halal_no) items.push("Produk bersertifikat halal")
  return items
}

async function homePage({ content, profile, products, categories, indexable }) {
  const slides = []
  for (const slide of (content.hero_slides || []).filter((item) => item.image_url)) {
    const url = await mediaUrl(slide.image_url)
    if (url) {
      slides.push({
        ...slide,
        resolved: url,
        img: await optimizeImage(url, [768, 1440, 1920], "100vw"),
      })
    }
  }
  const hero = slides.length
    ? `<div class="hero-slider${slides.length <= 1 ? " single" : ""}" id="hero-slider">
        <div class="slides" id="hero-slides">${slides
          .map(
            (slide, index) =>
              `<div class="slide hero-image${index === 0 ? " active" : ""}" data-slide="${index}">
                <img ${imgAttrs(
                  slide.img || { src: slide.resolved, sizes: "100vw" },
                  1920,
                  560
                )} alt="${escapeHtml(
                  slide.title || "PINSIN SNACK"
                )}" loading="${index === 0 ? "eager" : "lazy"}" ${
                  index === 0 ? 'fetchpriority="high"' : ""
                } />
              </div>`
          )
          .join("")}</div>
        ${slides.length > 1 ? `<div class="dots" id="hero-dots">${slides.map((_, index) => `<button type="button" data-i="${index}" class="${index === 0 ? "active" : ""}" aria-label="Banner ${index + 1}"></button>`).join("")}</div>` : ""}
      </div>`
    : ""

  const claim = profile.claims
  const lead = claim.tangan_pertama
    ? "Tangan pertama"
    : claim.manufaktur
      ? "Produsen kue kering"
      : null
  const h1Sub = [
    "Grosir & Eceran",
    profile.founding_year ? `Sejak ${profile.founding_year}` : null,
    lead,
  ]
    .filter(Boolean)
    .join(" • ")

  const categoryCards = categories
    .filter((category) => category.products.length)
    .slice(0, 8)
    .map(
      (category) =>
        `<a class="cat-card" href="${escapeHtml(category.url)}"><span class="name">${escapeHtml(
          category.name
        )}</span></a>`
    )
    .join("")

  return pageShell({
    title: "Pinsin Snack — Distributor Kue Kering Grosir & Eceran",
    description:
      profile.short_description ||
      "Pinsin Snack distributor kue kering dan snack: grosir & eceran, harga reseller, pengiriman dari Jakarta. Lihat katalog grosir dan ajukan kemitraan.",
    canonical: `${SITE_URL}/`,
    indexable,
    ogImage: profile.og_image_url || slides[0]?.resolved || undefined,
    preloadImage: slides[0]?.img || null,
    verification: profile.gsc_verification,
    active: "Beranda",
    jsonLdScripts: organizationLd(profile),
    body: `<main>
      ${
        hero
          ? `<section class="hero" aria-label="Sorotan beranda">${hero}</section>`
          : ""
      }
      <div class="wrap">
        <section class="hero-copy">
          <div class="eyebrow">PINSIN SNACK</div>
          <h1>Distributor <em>Kue Kering</em></h1>
          <p class="lead">${escapeHtml(h1Sub)}</p>
          <div class="hero-cta">
            <a class="btn" href="/katalog-grosir/">Lihat Katalog Grosir</a>
            <a class="btn secondary" href="/kemitraan-agen/">Ajukan Kemitraan</a>
          </div>
        </section>
        <div class="trust">${trustItems(profile, products.length)
          .map((item) => `<div class="item">${escapeHtml(item)}</div>`)
          .join("")}</div>
      </div>
      <div class="wrap">
        <section class="section">
          <div class="section-head"><h2>Kategori Produk</h2><a class="link" href="/katalog-grosir/">Lihat semua produk</a></div>
          <div class="cat-grid">${categoryCards || "<p>Katalog sedang diperbarui.</p>"}</div>
        </section>
        ${
          products.length
            ? `<section class="section">
          <div class="section-head"><h2>Produk Pilihan</h2><a class="link" href="/katalog-grosir/">Semua produk</a></div>
          <div class="grid">${products.slice(0, 8).map(productCard).join("")}</div>
        </section>`
            : ""
        }
        <section class="section cta-band">
          <h2>Beli grosir atau jadi mitra</h2>
          <p>Reseller, agen, dan toko bisa meminta daftar harga grosir. Isi formulir, lalu unduh daftar harga lewat tautan pribadi.</p>
          <div class="hero-cta">
            <a class="btn" href="/kemitraan-agen/#form">Unduh Daftar Harga Agen &amp; Grosir</a>
            <a class="btn secondary" href="/pusat-edukasi/">Pusat Edukasi</a>
          </div>
        </section>
        ${
          profile.short_description && profile.has_address
            ? `<section class="section"><div class="section-head"><h2>Tentang Pinsin Snack</h2><a class="link" href="/tentang-pinsin/">Selengkapnya</a></div><p>${escapeHtml(profile.short_description)}</p></section>`
            : ""
        }
      </div>
      <script>
        (function () {
          var slides = document.querySelectorAll("#hero-slides .slide")
          var dots = document.querySelectorAll("#hero-dots button")
          if (slides.length < 2) return
          var current = 0
          function show(index) {
            current = (index + slides.length) % slides.length
            slides.forEach(function (node, i) { node.classList.toggle("active", i === current) })
            dots.forEach(function (node, i) { node.classList.toggle("active", i === current) })
          }
          dots.forEach(function (node) { node.addEventListener("click", function () { show(Number(node.dataset.i)) }) })
          setInterval(function () { show(current + 1) }, 6000)
        })()
      </script>
    </main>`,
  })
}

function organizationLd(profile) {
  const data = {
    "@context": "https://schema.org",
    "@type": profile.has_address
      ? ["Organization", "WholesaleStore"]
      : ["Organization"],
    name: profile.brand_name || "Pinsin Snack",
    alternateName: profile.alternate_names.length
      ? profile.alternate_names
      : undefined,
    url: SITE_URL,
    ...(profile.logo_url ? { logo: profile.logo_url } : {}),
    ...(profile.founding_year
      ? { foundingDate: String(profile.founding_year) }
      : {}),
    ...(profile.short_description
      ? { description: profile.short_description }
      : {}),
    ...(profile.has_address
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: [profile.address.street, profile.address.district]
              .filter(Boolean)
              .join(", "),
            addressLocality: profile.address.city,
            addressRegion: profile.address.province,
            postalCode: profile.address.postal_code || undefined,
            addressCountry: profile.address.country_code || "ID",
          },
        }
      : {}),
    ...(profile.phone ? { telephone: profile.phone } : {}),
    ...(profile.opening_hours ? { openingHours: profile.opening_hours } : {}),
    ...(profile.whatsapp
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "sales",
            telephone: `+${profile.whatsapp.replace(/[^0-9]/g, "")}`,
            availableLanguage: ["id"],
          },
        }
      : {}),
  }
  const sameAs = [profile.google_business_url, ...(profile.social_urls || [])].filter(Boolean)
  if (sameAs.length) data.sameAs = sameAs
  return jsonLd(data)
}

function listingPage({ products, categories, indexable }) {
  const cards = categories
    .filter((category) => category.products.length)
    .map(
      (category) =>
        `<a class="chip" href="${escapeHtml(category.url)}">${escapeHtml(category.name)} (${category.products.length})</a>`
    )
    .join("")
  const body = `<main class="wrap">
      ${crumbs([{ label: "Beranda", url: "/" }, { label: "Katalog Grosir" }])}
      <div class="section-head"><h1>Katalog Grosir Kue Kering &amp; Snack</h1></div>
      <p>Harga yang tampil adalah harga eceran. Reseller, agen, dan grosir dapat meminta daftar harga khusus melalui <a href="/kemitraan-agen/">halaman kemitraan</a>.</p>
      ${cards ? `<div class="chips">${cards}</div>` : ""}
      ${
        products.length
          ? `<div class="grid">${products.map(productCard).join("")}</div>`
          : "<p>Belum ada produk yang tayang.</p>"
      }
    </main>`
  return pageShell({
    title: "Katalog Grosir Kue Kering & Snack — Pinsin Snack",
    description:
      "Katalog kue kering, snack, dan hampers Pinsin Snack. Grosir dan eceran, harga reseller tersedia untuk mitra terdaftar.",
    canonical: `${SITE_URL}/katalog-grosir/`,
    indexable,
    active: "Semua Produk",
    jsonLdScripts: jsonLd(breadcrumbLd([{ label: "Beranda", url: "/" }, { label: "Katalog Grosir" }])),
    body,
  })
}

function categoryPage({ category, products, categories, indexable }) {
  const others = categories
    .filter((item) => item.slug !== category.slug && item.products.length)
    .map(
      (item) =>
        `<a class="chip" href="${escapeHtml(item.url)}">${escapeHtml(item.name)}</a>`
    )
    .join("")
  const body = `<main class="wrap">
      ${crumbs([
        { label: "Beranda", url: "/" },
        { label: "Katalog Grosir", url: "/katalog-grosir/" },
        { label: category.name },
      ])}
      <div class="section-head"><h1>${escapeHtml(category.name)}</h1></div>
      ${category.description ? `<p>${escapeHtml(category.description)}</p>` : ""}
      ${others ? `<div class="chips">${others}</div>` : ""}
      <div class="grid">${products.map(productCard).join("")}</div>
    </main>`
  return pageShell({
    title: `${category.name} — Grosir & Eceran | Pinsin Snack`,
    description:
      category.description ||
      `${category.name} Pinsin Snack untuk grosir dan eceran. Lihat kemasan, harga, dan ajukan harga grosir.`,
    canonical: `${SITE_URL}${category.url}`,
    indexable,
    active: "Semua Produk",
    jsonLdScripts: jsonLd(
      breadcrumbLd([
        { label: "Beranda", url: "/" },
        { label: "Katalog Grosir", url: "/katalog-grosir/" },
        { label: category.name },
      ])
    ),
    body,
  })
}

function productPage({ product, related, profile, indexable }) {
  const price = publicPrice(product)
  const meta = product.metadata || {}
  const images = product.images.length
    ? product.images
    : product.thumbnailUrl
      ? [
          {
            url: product.thumbnailUrl,
            alt: product.title,
            img: product.thumbImg,
          },
        ]
      : []

  const specRows = []
  const skuList = product.variants
    .map((variant) => variant.sku)
    .filter(Boolean)
  if (skuList.length) specRows.push(["SKU", skuList.join(", ")])
  if (product.variants.length)
    specRows.push([
      "Kemasan",
      product.variants
        .map((variant) => variant.title)
        .filter((title) => title && !/^default variant$/i.test(title))
        .join(" • "),
    ])
  const moqList = product.variants
    .map((variant) => Number(variant.metadata?.moq))
    .filter((value) => Number.isFinite(value) && value > 0)
  if (moqList.length)
    specRows.push(["Minimal pesan", `${Math.min(...moqList)} box`])
  if (meta.shelf_life) specRows.push(["Masa simpan", String(meta.shelf_life)])
  if (meta.packaging_note)
    specRows.push(["Keterangan kemasan", String(meta.packaging_note)])
  if (meta.halal_reference)
    specRows.push(["Referensi halal", String(meta.halal_reference)])
  if (meta.pirt_reference)
    specRows.push(["Referensi P-IRT", String(meta.pirt_reference)])
  if (meta.shipping_notes)
    specRows.push(["Pengiriman", String(meta.shipping_notes)])
  if (meta.custom_order) specRows.push(["Pesanan khusus", "Bisa dipesan custom"])

  const variantOptions = product.variants
    .map(
      (variant) =>
        `<option value="${escapeHtml(variant.id)}">${escapeHtml(
          variant.title
        )}${variant.sku ? ` — ${escapeHtml(variant.sku)}` : ""}</option>`
    )
    .join("")

  const description = String(product.description || "").trim()
  const whatsapp = (profile.whatsapp || "").replace(/[^0-9]/g, "")
  const waText = encodeURIComponent(
    `Halo Pinsin Snack, saya ingin bertanya tentang ${product.title} (grosir).`
  )

  const offers = price
    ? {
        "@type": "Offer",
        price: String(price),
        priceCurrency: "IDR",
        availability: "https://schema.org/InStock",
        url: SITE_URL + product.url,
      }
    : null

  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    ...(description ? { description: description.slice(0, 5000) } : {}),
    ...(images.length ? { image: images.map((image) => image.url) } : {}),
    ...(skuList.length ? { sku: skuList[0] } : {}),
    ...(product.collection?.title ? { category: product.collection.title } : {}),
    brand: { "@type": "Brand", name: profile.brand_name || "Pinsin Snack" },
    url: SITE_URL + product.url,
    ...(offers ? { offers } : {}),
    ...(specRows.length
      ? {
          additionalProperty: specRows.map(([name, value]) => ({
            "@type": "PropertyValue",
            name,
            value,
          })),
        }
      : {}),
  }

  const body = `<main class="wrap">
      ${crumbs([
        { label: "Beranda", url: "/" },
        { label: "Katalog Grosir", url: "/katalog-grosir/" },
        ...(product.categories[0]
          ? [
              {
                label: product.categories[0].name,
                url: `/katalog-grosir/${product.categories[0].handle}/`,
              },
            ]
          : []),
        { label: product.title },
      ])}
      <div class="product-top">
        <div class="product-media">${
          images.length
            ? `<img ${imgAttrs(
                images[0].img || { src: images[0].url },
                800,
                800
              )} alt="${escapeHtml(
                images[0].alt || product.title
              )}" loading="eager" fetchpriority="high" />`
            : ""
        }</div>
        <div class="product-info">
          <h1>${escapeHtml(product.title)}</h1>
          ${price ? `<div class="price-lg">${idr(price)} <small>/ box</small></div>` : ""}
          <p class="muted">Harga eceran. Harga reseller dan grosir diberikan setelah pendaftaran mitra.</p>
          ${
            variantOptions
              ? `<div class="field"><label for="variant">Pilih kemasan</label><select id="variant">${variantOptions}</select></div>
                 <div class="field"><label for="qty">Jumlah</label><input id="qty" type="number" min="1" value="1" inputmode="numeric" /></div>
                 <div class="actions"><button class="btn" id="add-to-cart" type="button">Tambah ke keranjang</button></div>`
              : ""
          }
          <div class="actions">
            ${
              whatsapp
                ? `<a class="btn secondary" href="https://wa.me/${whatsapp}?text=${waText}" rel="noopener">Pesan via WhatsApp</a>`
                : ""
            }
            <a class="btn secondary" href="/kemitraan-agen/#form">Tanya harga grosir</a>
          </div>
          ${description ? `<div class="description"><p>${escapeHtml(description).replace(/\n/g, "<br />")}</p></div>` : ""}
        </div>
      </div>
      ${
        specRows.length
          ? `<section class="section"><h2>Spesifikasi</h2><table class="spec-table"><tbody>${specRows
              .map(
                ([name, value]) =>
                  `<tr><th scope="row">${escapeHtml(name)}</th><td>${escapeHtml(value)}</td></tr>`
              )
              .join("")}</tbody></table></section>`
          : ""
      }
      ${
        related.length
          ? `<section class="section"><div class="section-head"><h2>Produk terkait</h2></div><div class="grid">${related
              .map(productCard)
              .join("")}</div></section>`
          : ""
      }
      <script>
        (function () {
          var button = document.getElementById("add-to-cart")
          if (!button || !window.Pinsin) return
          button.addEventListener("click", function () {
            var variant = document.getElementById("variant")
            var qty = document.getElementById("qty")
            button.disabled = true
            window.Pinsin.addToCart(variant.value, Number(qty.value || 1))
              .then(function () { window.location.href = "/cart.html" })
              .catch(function (error) {
                alert(error.message || "Gagal menambah ke keranjang.")
                button.disabled = false
              })
          })
        })()
      </script>
    </main>`

  return pageShell({
    title: `${product.title} — Harga Grosir & Eceran | Pinsin Snack`,
    description: description
      ? description.slice(0, 155)
      : `${product.title} dari Pinsin Snack. Lihat kemasan, harga, dan cara pesan grosir.`,
    canonical: `${SITE_URL}${product.url}`,
    indexable,
    ogImage: images[0]?.url,
    preloadImage: images[0]?.img || null,
    ogType: "product",
    active: "Semua Produk",
    jsonLdScripts:
      jsonLd(productLd) +
      jsonLd(
        breadcrumbLd([
          { label: "Beranda", url: "/" },
          { label: "Katalog Grosir", url: "/katalog-grosir/" },
          { label: product.title },
        ])
      ),
    body,
  })
}

function brandsPage({ brands, indexable }) {
  const visible = brands.filter((brand) => brand.products.length || brand.description)
  return pageShell({
    title: "Merek Produk — Pinsin Snack",
    description:
      "Merek kue kering dan snack yang tersedia di Pinsin Snack untuk pembelian grosir dan eceran.",
    canonical: `${SITE_URL}/merek/`,
    indexable,
    active: "Brand",
    jsonLdScripts: jsonLd(breadcrumbLd([{ label: "Beranda", url: "/" }, { label: "Merek" }])),
    body: `<main class="wrap">
      ${crumbs([{ label: "Beranda", url: "/" }, { label: "Merek" }])}
      <div class="section-head"><h1>Merek Produk</h1></div>
      <div class="grid">${visible
        .map(
          (brand) => `<a class="card" href="/merek/${escapeHtml(brand.slug)}/">
            <div class="body"><h3>${escapeHtml(brand.name)}</h3>
            ${brand.description ? `<p class="moq">${escapeHtml(brand.description)}</p>` : ""}
            <div class="moq">${brand.products.length} produk</div></div>
          </a>`
        )
        .join("")}</div>
    </main>`,
  })
}

function brandPage({ brand, indexable, profile }) {
  const body = `<main class="wrap">
      ${crumbs([
        { label: "Beranda", url: "/" },
        { label: "Merek", url: "/merek/" },
        { label: brand.name },
      ])}
      <div class="section-head"><h1>${escapeHtml(brand.name)}</h1></div>
      ${brand.description ? `<p>${escapeHtml(brand.description)}</p>` : ""}
      <div class="grid">${brand.products
        .map(
          (product) =>
            `<a class="card" href="/katalog-grosir/${escapeHtml(product.handle)}/">
              <div class="body"><h3>${escapeHtml(product.title)}</h3>
              <div class="moq">${(product.variants || []).length} pilihan kemasan</div></div>
            </a>`
        )
        .join("")}</div>
    </main>`
  return pageShell({
    title: `${brand.name} — Pinsin Snack`,
    description:
      brand.description ||
      `Produk ${brand.name} di Pinsin Snack. Tersedia untuk grosir dan eceran.`,
    canonical: `${SITE_URL}/merek/${brand.slug}/`,
    indexable,
    active: "Brand",
    jsonLdScripts: jsonLd(
      breadcrumbLd([
        { label: "Beranda", url: "/" },
        { label: "Merek", url: "/merek/" },
        { label: brand.name },
      ])
    ),
    body,
  })
}

function cmsPage({ page, indexable, profile }) {
  const title = page.meta_title || page.title
  const description =
    page.meta_description || String(page.body_html || "").replace(/<[^>]+>/g, " ").trim().slice(0, 155)
  return pageShell({
    title: `${title} — Pinsin Snack`,
    description: description || `${page.title} — Pinsin Snack.`,
    canonical: page.canonical_url || `${SITE_URL}/halaman/${page.slug}/`,
    indexable,
    active: "",
    jsonLdScripts: jsonLd(
      breadcrumbLd([
        { label: "Beranda", url: "/" },
        { label: page.title, url: `/halaman/${page.slug}/` },
      ])
    ),
    body: `<main class="wrap">
      ${crumbs([{ label: "Beranda", url: "/" }, { label: page.title }])}
      <article class="article-body">
        <h1>${escapeHtml(page.title)}</h1>
        ${page.body_html}
      </article>
    </main>`,
  })
}

function privacyPage({ indexable, profile }) {
  const number = (profile.whatsapp || "").replace(/[^0-9]/g, "")
  const contact = number
    ? `<p>Untuk meminta akses, perbaikan, atau penghapusan data Anda, hubungi kami melalui <a href="https://wa.me/${number}" rel="noopener">WhatsApp</a>.</p>`
    : ""
  return pageShell({
    title: "Kebijakan Privasi — Pinsin Snack",
    description:
      "Data yang dikumpulkan melalui formulir kemitraan Pinsin Snack, tujuannya, dan cara meminta perubahan atau penghapusan data.",
    canonical: `${SITE_URL}/halaman/kebijakan-privasi/`,
    indexable,
    active: "",
    jsonLdScripts: jsonLd(
      breadcrumbLd([
        { label: "Beranda", url: "/" },
        { label: "Kebijakan Privasi", url: "/halaman/kebijakan-privasi/" },
      ])
    ),
    body: `<main class="wrap">
      ${crumbs([
        { label: "Beranda", url: "/" },
        { label: "Kebijakan Privasi" },
      ])}
      <article class="article-body">
        <h1>Kebijakan Privasi</h1>
        <p>Halaman ini menjelaskan data yang dikumpulkan Pinsin Snack melalui formulir kemitraan dan cara data itu digunakan.</p>
        <h2>Data yang dikumpulkan</h2>
        <p>Formulir kemitraan meminta nama, nama toko atau perusahaan (opsional), kota dan provinsi (opsional), jenis pembeli, perkiraan volume (opsional), nomor WhatsApp, email (opsional), dan pesan (opsional). Sistem juga mencatat halaman asal dan parameter kampanye.</p>
        <h2>Tujuan</h2>
        <p>Data digunakan untuk menindaklanjuti permintaan harga grosir atau kemitraan, mengirimkan tautan daftar harga, dan menghubungi Anda melalui WhatsApp. Data tidak dijual kepada pihak lain.</p>
        <h2>Dasar pemrosesan</h2>
        <p>Data diproses atas dasar persetujuan yang Anda berikan dengan mencentang kotak persetujuan sebelum mengirim formulir.</p>
        <h2>Hak Anda</h2>
        ${contact || "<p>Anda dapat meminta akses, perbaikan, atau penghapusan data dengan menghubungi Pinsin Snack.</p>"}
      </article>
    </main>`,
  })
}

function articlesIndex({ articles, indexable }) {
  return pageShell({
    title: "Pusat Edukasi — Panduan Grosir Kue Kering | Pinsin Snack",
    description:
      "Panduan praktis untuk reseller, agen, dan toko: memilih supplier, menghitung margin, dan mengirim kue kering antarpulau.",
    canonical: `${SITE_URL}/pusat-edukasi/`,
    indexable,
    active: "Pusat Edukasi",
    jsonLdScripts: jsonLd(
      breadcrumbLd([
        { label: "Beranda", url: "/" },
        { label: "Pusat Edukasi", url: "/pusat-edukasi/" },
      ])
    ),
    body: `<main class="wrap">
      ${crumbs([{ label: "Beranda", url: "/" }, { label: "Pusat Edukasi" }])}
      <div class="section-head"><h1>Pusat Edukasi</h1></div>
      <p>Artikel untuk calon mitra dan pembeli grosir. Semua angka dihitung dari harga yang Anda masukkan sendiri.</p>
      <div class="grid">${articles
        .map(
          (article) => `<a class="card" href="/pusat-edukasi/${escapeHtml(article.slug)}/">
            <div class="body">
              <h3>${escapeHtml(article.title)}</h3>
              ${article.excerpt ? `<p class="moq">${escapeHtml(article.excerpt)}</p>` : ""}
              <div class="moq">${article.published_at ? new Date(article.published_at).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" }) : ""}${
                article.author_name ? ` · ${escapeHtml(article.author_name)}` : ""
              }</div>
            </div>
          </a>`
        )
        .join("")}</div>
      ${articles.length ? "" : "<p>Belum ada artikel terbit.</p>"}
    </main>`,
  })
}

function articlePage({ article, products, indexable }) {
  const showAuthor = Boolean(article.author_name)
  const ld = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.excerpt || undefined,
    url: `${SITE_URL}/pusat-edukasi/${article.slug}/`,
    datePublished: article.published_at || undefined,
    dateModified: article.updated_at || undefined,
    ...(showAuthor
      ? {
          author: {
            "@type": "Person",
            name: article.author_name,
            ...(article.author_role ? { jobTitle: article.author_role } : {}),
          },
        }
      : {}),
    publisher: { "@type": "Organization", name: "Pinsin Snack" },
    ...(article.og_image_url ? { image: article.og_image_url } : {}),
  }
  const related = (article.related_handles || [])
    .map((handle) => products.find((product) => product.handle === handle))
    .filter(Boolean)

  return pageShell({
    title: article.meta_title || `${article.title} — Pusat Edukasi Pinsin Snack`,
    description:
      article.meta_description ||
      article.excerpt ||
      `${article.title} — panduan dari Pinsin Snack.`,
    canonical: article.canonical_url || `${SITE_URL}/pusat-edukasi/${article.slug}/`,
    indexable,
    ogImage: article.og_image_url || undefined,
    ogType: "article",
    active: "Pusat Edukasi",
    jsonLdScripts:
      (showAuthor ? jsonLd(ld) : "") +
      jsonLd(
        breadcrumbLd([
          { label: "Beranda", url: "/" },
          { label: "Pusat Edukasi", url: "/pusat-edukasi/" },
          { label: article.title },
        ])
      ),
    body: `<main class="wrap">
      ${crumbs([
        { label: "Beranda", url: "/" },
        { label: "Pusat Edukasi", url: "/pusat-edukasi/" },
        { label: article.title },
      ])}
      <article class="article-body">
        <h1>${escapeHtml(article.title)}</h1>
        ${article.excerpt ? `<p class="summary">${escapeHtml(article.excerpt)}</p>` : ""}
        ${article.body_html}
      </article>
      ${
        showAuthor
          ? `<section class="author-box">
              ${
                article.author_photo_url
                  ? `<img src="${escapeHtml(article.author_photo_url)}" alt="${escapeHtml(article.author_name)}" width="56" height="56" loading="lazy" />`
                  : ""
              }
              <div><strong>${escapeHtml(article.author_name)}</strong>${
                article.author_role ? `<br /><span>${escapeHtml(article.author_role)}</span>` : ""
              }</div>
            </section>`
          : ""
      }
      ${
        related.length
          ? `<section class="section"><div class="section-head"><h2>Produk terkait</h2></div><div class="grid">${related
              .map(productCard)
              .join("")}</div></section>`
          : ""
      }
    </main>`,
  })
}

function partnershipPage({ profile, indexable }) {
  const whatsapp = (profile.whatsapp || "").replace(/[^0-9]/g, "")
  const waText = encodeURIComponent(
    "Halo Pinsin Snack, saya ingin bertanya tentang kemitraan reseller/agen."
  )
  return pageShell({
    title: "Kemitraan Agen & Reseller — Pinsin Snack",
    description:
      "Menjadi reseller, agen, atau distributor Pinsin Snack: alur pendaftaran, daftar harga grosir, dan simulasi margin.",
    canonical: `${SITE_URL}/kemitraan-agen/`,
    indexable,
    active: "Grosir & Agen",
    jsonLdScripts: jsonLd(
      breadcrumbLd([
        { label: "Beranda", url: "/" },
        { label: "Kemitraan Agen", url: "/kemitraan-agen/" },
      ])
    ),
    body: `<main class="wrap">
      ${crumbs([{ label: "Beranda", url: "/" }, { label: "Kemitraan Agen" }])}
      <div class="section-head"><h1>Kemitraan Reseller, Agen &amp; Grosir</h1></div>
      <p>Pinsin Snack melayani pembelian eceran dan grosir. Mitra yang disetujui mendapat daftar harga sesuai kelompok pelanggannya: Retail, Reseller, atau Grosir. Besaran harga mengikuti daftar harga resmi yang berlaku pada saat pesanan.</p>
      <section class="section">
        <h2>Cara menjadi mitra</h2>
        <ol>
          <li>Isi formulir kemitraan di bawah.</li>
          <li>Tim kami menghubungi Anda melalui WhatsApp.</li>
          <li>Daftar harga grosir dikirim lewat tautan pribadi setelah data diverifikasi.</li>
        </ol>
      </section>
      <section class="section">
        <h2>Simulasi margin</h2>
        <p class="muted">Hitung sendiri memakai harga beli dan harga jual Anda. Tidak ada harga rahasia yang ditampilkan di sini.</p>
        <div class="sim">
          <label>Harga beli per box (Rp)<input id="sim-buy" type="number" min="0" inputmode="numeric" /></label>
          <label>Harga jual per box (Rp)<input id="sim-sell" type="number" min="0" inputmode="numeric" /></label>
          <label>Terjual per bulan (box)<input id="sim-qty" type="number" min="0" inputmode="numeric" /></label>
          <div class="sim-result" id="sim-result">Margin: —</div>
        </div>
      </section>
      <section class="section" id="form">
        <h2>Ajukan kemitraan / unduh daftar harga</h2>
        <form id="lead-form" class="lead-form" novalidate>
          <div class="row-2">
            <label>Nama <span aria-hidden="true">*</span><input name="name" required maxlength="120" /></label>
            <label>Toko / perusahaan<input name="company_name" maxlength="160" /></label>
            <label>Kota<input name="city" maxlength="80" /></label>
            <label>Provinsi<input name="province" maxlength="80" /></label>
            <label>Jenis pembeli
              <select name="buyer_type">
                <option value="reseller">Reseller</option>
                <option value="agen">Agen</option>
                <option value="distributor">Distributor</option>
                <option value="korporat">Korporat</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </label>
            <label>Perkiraan volume per bulan<input name="est_volume" maxlength="120" placeholder="Contoh: 50 box" /></label>
            <label>WhatsApp <span aria-hidden="true">*</span><input name="whatsapp" required inputmode="tel" placeholder="08123456789" /></label>
            <label>Email (opsional)<input name="email" type="email" maxlength="160" /></label>
          </div>
          <label>Pesan<textarea name="message" rows="3" maxlength="2000"></textarea></label>
          <label class="consent"><input type="checkbox" name="consent" required /> Saya setuju data ini diproses oleh Pinsin Snack untuk menindaklanjuti permintaan kemitraan, sesuai <a href="/halaman/kebijakan-privasi/">Kebijakan Privasi</a>.</label>
          <div class="hidden" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off" /></label></div>
          <div class="actions"><button class="btn" type="submit">Kirim &amp; dapatkan daftar harga</button></div>
          <div id="lead-result" class="note hidden" role="status"></div>
        </form>
        ${
          whatsapp
            ? `<p><a class="btn secondary" href="https://wa.me/${whatsapp}?text=${waText}" rel="noopener">Tanya via WhatsApp</a></p>`
            : ""
        }
      </section>
      <script>
        (function () {
          var buy = document.getElementById("sim-buy")
          var sell = document.getElementById("sim-sell")
          var qty = document.getElementById("sim-qty")
          var out = document.getElementById("sim-result")
          function money(value) { return "Rp " + Math.round(value || 0).toLocaleString("id-ID") }
          function update() {
            var b = Number(buy.value || 0), s = Number(sell.value || 0), q = Number(qty.value || 0)
            if (!b || !s) { out.textContent = "Margin: —"; return }
            var margin = ((s - b) / b) * 100
            out.innerHTML = "Margin: <strong>" + margin.toFixed(1) + "%</strong> · Laba per box: <strong>" +
              money(s - b) + "</strong> · Laba per bulan: <strong>" + money((s - b) * q) + "</strong>"
          }
          ;[buy, sell, qty].forEach(function (node) { node.addEventListener("input", update) })

          var form = document.getElementById("lead-form")
          var result = document.getElementById("lead-result")
          form.addEventListener("submit", function (event) {
            event.preventDefault()
            var data = new FormData(form)
            var payload = {}
            data.forEach(function (value, key) { payload[key] = value })
            payload.consent = data.get("consent") === "on"
            var params = new URLSearchParams(location.search)
            payload.source_page = location.pathname
            payload.utm_source = params.get("utm_source") || ""
            payload.utm_medium = params.get("utm_medium") || ""
            payload.utm_campaign = params.get("utm_campaign") || ""
            result.classList.remove("hidden")
            result.textContent = "Mengirim..."
            fetch((window.STORE_CONFIG && window.STORE_CONFIG.API_URL ? window.STORE_CONFIG.API_URL : "/api") + "/store/b2b-leads", {
              method: "POST",
              headers: { "content-type": "application/json", "x-publishable-api-key": (window.STORE_CONFIG || {}).PUBLISHABLE_KEY || "" },
              body: JSON.stringify(payload),
            }).then(function (response) {
              return response.json().then(function (json) { return { ok: response.ok, json: json } })
            }).then(function (response) {
              if (!response.ok) {
                result.textContent = response.json.message || "Gagal mengirim formulir."
                return
              }
              var parts = [response.json.message || "Terima kasih."]
              if (response.json.price_list_url) {
                parts.push('<a class="btn" href="' + response.json.price_list_url + '">Unduh daftar harga</a>')
              }
              if (response.json.whatsapp_url) {
                parts.push('<a class="btn secondary" href="' + response.json.whatsapp_url + '" rel="noopener">Buka WhatsApp</a>')
              }
              result.innerHTML = parts.join(" ")
              form.reset()
            }).catch(function () {
              result.textContent = "Terjadi kesalahan. Silakan coba lagi atau hubungi WhatsApp."
            })
          })
        })()
      </script>
    </main>`,
  })
}

function aboutPage({ profile, indexable }) {
  const address = profile.has_address
    ? [
        profile.address.street,
        profile.address.district,
        profile.address.city,
        profile.address.province,
        profile.address.postal_code,
      ]
        .filter(Boolean)
        .join(", ")
    : null
  const mapLink = profile.google_business_url
    ? `<p><a href="${escapeHtml(profile.google_business_url)}" rel="noopener">Lihat lokasi di Google</a></p>`
    : ""
  const legal = [
    profile.halal_no
      ? `Halal: ${profile.halal_no}${profile.halal_issuer ? ` (${profile.halal_issuer})` : ""}${profile.halal_expiry ? `, berlaku sampai ${profile.halal_expiry}` : ""}`
      : null,
    profile.pirt_no ? `P-IRT: ${profile.pirt_no}` : null,
    profile.bpom_no ? `BPOM/MD: ${profile.bpom_no}` : null,
  ].filter(Boolean)

  return pageShell({
    title: "Tentang Pinsin Snack — Distributor Kue Kering",
    description:
      profile.short_description ||
      "Profil Pinsin Snack: distributor kue kering dan snack untuk grosir dan eceran.",
    canonical: `${SITE_URL}/tentang-pinsin/`,
    indexable,
    ogImage: profile.og_image_url || undefined,
    active: "",
    jsonLdScripts: organizationLd(profile),
    body: `<main class="wrap">
      ${crumbs([{ label: "Beranda", url: "/" }, { label: "Tentang Pinsin" }])}
      <article class="article-body">
        <h1>Tentang Pinsin Snack</h1>
        ${profile.short_description ? `<p class="summary">${escapeHtml(profile.short_description)}</p>` : ""}
        ${
          profile.founding_year
            ? `<p>Pinsin Snack berdagang sejak ${profile.founding_year}.</p>`
            : ""
        }
        ${profile.claims.pengiriman_nasional ? "<p>Pengiriman ke seluruh Indonesia.</p>" : ""}
        ${profile.claims.tangan_pertama ? "<p>Produk dari tangan pertama.</p>" : ""}
        ${profile.claims.manufaktur ? "<p>Diproduksi sendiri oleh Pinsin Snack.</p>" : ""}
        <h2>Alamat & kontak</h2>
        <p>${escapeHtml(profile.brand_name || "Pinsin Snack")}${address ? `<br />${escapeHtml(address)}` : ""}${profile.phone ? `<br />Telepon: ${escapeHtml(profile.phone)}` : ""}${profile.whatsapp ? `<br />WhatsApp: ${escapeHtml(profile.whatsapp)}` : ""}${profile.email ? `<br />Email: ${escapeHtml(profile.email)}` : ""}${profile.opening_hours ? `<br />Jam buka: ${escapeHtml(profile.opening_hours)}` : ""}</p>
        ${mapLink}
        ${legal.length ? `<h2>Legalitas</h2><ul>${legal.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}
      </article>
    </main>`,
  })
}

function conditionalPage({ title, intro, profile, indexable, pathName }) {
  return pageShell({
    title: `${title} — Pinsin Snack`,
    description: intro,
    canonical: `${SITE_URL}${pathName}`,
    indexable,
    active: "",
    body: `<main class="wrap">
      ${crumbs([{ label: "Beranda", url: "/" }, { label: title }])}
      <article class="article-body">
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(intro)}</p>
        ${profile.whatsapp ? `<p><a class="btn" href="https://wa.me/${profile.whatsapp.replace(/[^0-9]/g, "")}" rel="noopener">Hubungi via WhatsApp</a></p>` : ""}
      </article>
    </main>`,
  })
}

function notFoundPage({ indexable }) {
  return pageShell({
    title: "Halaman tidak ditemukan — Pinsin Snack",
    description: "Halaman yang Anda cari tidak ditemukan.",
    canonical: `${SITE_URL}/404.html`,
    indexable: false,
    body: `<main class="wrap">
      <div class="section-head"><h1>Halaman tidak ditemukan</h1></div>
      <p>Alamat ini tidak tersedia. Silakan mulai dari <a href="/">beranda</a> atau <a href="/katalog-grosir/">katalog grosir</a>.</p>
    </main>`,
  })
}

/* ------------------------------- SEO files ------------------------------- */

function robotsTxt(indexable) {
  const lines = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /cart.html",
    "Disallow: /checkout.html",
    "Disallow: /account.html",
    "Disallow: /login.html",
    "Disallow: /register.html",
    "Disallow: /wishlist.html",
    "Disallow: /api/",
    "Disallow: /*?sort=",
    "Disallow: /*?filter=",
  ]
  if (indexable) lines.push("", "Sitemap: https://pinsin.io/sitemap.xml")
  return lines.join("\n") + "\n"
}

function sitemapXml(urls) {
  const entries = urls
    .map(
      (entry) => `  <url>
    <loc>${escapeHtml(SITE_URL + entry.url)}</loc>${entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : ""}
  </url>`
    )
    .join("\n")
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`
}

function llmsTxt({ profile, products, categories }) {
  const lines = [
    "# Pinsin Snack",
    "",
    profile.short_description ||
      "Distributor kue kering dan snack di Jakarta. Melayani grosir dan eceran.",
    "",
    "## Produk",
  ]
  for (const product of products.slice(0, 30)) {
    const price = publicPrice(product)
    lines.push(
      `- ${product.title}${price ? ` — ${idr(price)} (eceran)` : ""}: ${SITE_URL}${product.url}`
    )
  }
  if (categories.length) {
    lines.push("", "## Kategori")
    for (const category of categories) {
      lines.push(`- ${category.name}: ${SITE_URL}${category.url}`)
    }
  }
  lines.push("", "## Grosir")
  lines.push(
    `- Kemitraan reseller/agen/distributor: ${SITE_URL}/kemitraan-agen/`
  )
  if (profile.claims.pengiriman_nasional)
    lines.push("- Pengiriman: ke seluruh Indonesia.")
  lines.push("")
  lines.push("## Kontak")
  if (profile.whatsapp) lines.push(`- WhatsApp: +${profile.whatsapp.replace(/[^0-9]/g, "")}`)
  if (profile.phone) lines.push(`- Telepon: ${profile.phone}`)
  if (profile.email) lines.push(`- Email: ${profile.email}`)
  if (profile.has_address)
    lines.push(
      `- Alamat: ${[profile.address.street, profile.address.city, profile.address.province].filter(Boolean).join(", ")}`
    )
  lines.push("")
  return lines.join("\n")
}

/* --------------------------------- main ---------------------------------- */

async function main() {
  if (fs.existsSync(LOCK_FILE)) {
    const age = Date.now() - fs.statSync(LOCK_FILE).mtimeMs
    if (age < 5 * 60 * 1000) {
      console.log("[generate-site] another run is in progress, skipping")
      return
    }
  }
  fs.writeFileSync(LOCK_FILE, String(process.pid))

  try {
    config = readConfig()
    const data = await loadData()
    const indexable = indexableNow(data.profile)

    // Categories that actually have visible products.
    const categories = data.categories
      .map((category) => ({
        ...category,
        url: `/katalog-grosir/${category.handle}/`,
        products: data.products.filter((product) =>
          product.categories.some((item) => item.id === category.id)
        ),
      }))
      .filter((category) => category.products.length)

    const sampleForMedia = data.products[0]?.thumbnail || null
    await resolveMediaBase(sampleForMedia)

    const urls = []
    const addUrl = (url, lastmod) => urls.push({ url, lastmod: lastmod || null })

    writeAtomic("index.html", await homePage({ ...data, categories, indexable }))
    addUrl("/")

    writeAtomic(
      "katalog-grosir/index.html",
      listingPage({ products: data.products, categories, indexable })
    )
    addUrl("/katalog-grosir/")

    for (const category of categories) {
      writeAtomic(
        `katalog-grosir/${category.handle}/index.html`,
        categoryPage({ category, products: category.products, categories, indexable })
      )
      addUrl(category.url, category.updated_at)
    }

    for (const product of data.products) {
      const related = data.products
        .filter(
          (other) =>
            other.id !== product.id &&
            other.categories.some((category) =>
              product.categories.some((item) => item.id === category.id)
            )
        )
        .slice(0, 4)
      writeAtomic(
        `katalog-grosir/${product.handle}/index.html`,
        productPage({ product, related, profile: data.profile, indexable })
      )
      addUrl(product.url, product.updated_at)
    }

    const visibleBrands = data.brands.filter((brand) => brand.products.length || brand.description)
    if (visibleBrands.length) {
      writeAtomic("merek/index.html", brandsPage({ brands: visibleBrands, indexable }))
      addUrl("/merek/")
      for (const brand of visibleBrands) {
        writeAtomic(
          `merek/${brand.slug}/index.html`,
          brandPage({ brand, indexable, profile: data.profile })
        )
        addUrl(`/merek/${brand.slug}/`, brand.updated_at)
      }
    }

    for (const page of data.pages) {
      writeAtomic(
        `halaman/${page.slug}/index.html`,
        cmsPage({ page, indexable, profile: data.profile })
      )
      addUrl(`/halaman/${page.slug}/`, page.updated_at)
    }

    // The lead form links to this page for consent. Until the owner creates a
    // Halaman with this slug, a minimal factual version is generated so the
    // link never 404s; once the Halaman exists it overwrites this file.
    if (!data.pages.some((page) => page.slug === "kebijakan-privasi")) {
      writeAtomic(
        "halaman/kebijakan-privasi/index.html",
        privacyPage({ indexable, profile: data.profile })
      )
      addUrl("/halaman/kebijakan-privasi/")
    }

    writeAtomic(
      "pusat-edukasi/index.html",
      articlesIndex({ articles: data.articles, indexable })
    )
    addUrl("/pusat-edukasi/")
    for (const article of data.articles) {
      writeAtomic(
        `pusat-edukasi/${article.slug}/index.html`,
        articlePage({ article, products: data.products, indexable })
      )
      addUrl(`/pusat-edukasi/${article.slug}/`, article.updated_at)
    }

    writeAtomic(
      "kemitraan-agen/index.html",
      partnershipPage({ profile: data.profile, indexable })
    )
    addUrl("/kemitraan-agen/")

    if (data.profile.has_address) {
      writeAtomic(
        "tentang-pinsin/index.html",
        aboutPage({ profile: data.profile, indexable })
      )
      addUrl("/tentang-pinsin/")
    } else {
      // Never keep a stale page that could show an old address.
      fs.rmSync(path.join(OUT, "tentang-pinsin"), { recursive: true, force: true })
    }

    const conditionalPages = [
      {
        enabled:
          data.profile.features.maklon_page && data.profile.claims.maklon,
        dir: "maklon-private-label",
        title: "Maklon & Private Label",
        intro:
          "Pinsin Snack menerima permintaan maklon dan private label. Silakan hubungi kami untuk membahas kebutuhan produk dan kemasan.",
      },
      {
        enabled: data.profile.features.kapasitas_page,
        dir: "kapasitas-legalitas",
        title: "Kapasitas & Legalitas",
        intro:
          "Informasi kapasitas produksi dan legalitas yang telah diverifikasi oleh Pinsin Snack.",
      },
    ]
    for (const item of conditionalPages) {
      const target = path.join(OUT, item.dir)
      if (item.enabled) {
        writeAtomic(
          `${item.dir}/index.html`,
          conditionalPage({
            title: item.title,
            intro: item.intro,
            profile: data.profile,
            indexable,
            pathName: `/${item.dir}/`,
          })
        )
        addUrl(`/${item.dir}/`)
      } else {
        fs.rmSync(target, { recursive: true, force: true })
      }
    }

    writeAtomic("404.html", notFoundPage({ indexable }))
    writeAtomic("robots.txt", robotsTxt(indexable))
    writeAtomic(
      "sitemap.xml",
      sitemapXml(indexable ? urls : [])
    )
    writeAtomic("llms.txt", llmsTxt({ ...data, categories }))

    // nginx map so old ?kategori= links 301 to the canonical category URL.
    // Both the percent-encoded and decoded forms are mapped because the
    // value of $arg_* is whatever arrived on the wire.
    const mapLines = [
      "# Generated by scripts/generate-site.cjs - do not edit by hand.",
      "# Included by deploy/nginx/pinsin.io.conf (installed as a snippet).",
      "map $arg_kategori $pinsin_category_path {",
      '  default "";',
    ]
    for (const category of categories) {
      const target = `/katalog-grosir/${category.handle}/`
      const encoded = encodeURIComponent(category.name)
      mapLines.push(`  "${encoded}" "${target}";`)
      if (encoded !== category.name) {
        mapLines.push(`  "${category.name.replace(/"/g, '\\"')}" "${target}";`)
      }
    }
    mapLines.push("}", "")
    const mapPath = path.join(ROOT, "deploy", "nginx", "pinsin-redirects.conf")
    fs.mkdirSync(path.dirname(mapPath), { recursive: true })
    fs.writeFileSync(mapPath, mapLines.join("\n"))

    // A machine-readable marker so the timer can skip unchanged content.
    fs.writeFileSync(
      path.join("/tmp", "pinsin-generate-site.json"),
      JSON.stringify({ at: new Date().toISOString(), indexable, pages: urls.length })
    )

    console.log(
      `[generate-site] ok: ${urls.length} URLs, indexing ${indexable ? "ON" : "OFF"}`
    )
  } finally {
    try {
      fs.unlinkSync(LOCK_FILE)
    } catch {
      /* ignore */
    }
  }
}

main().catch((error) => {
  console.error("[generate-site] failed:", error.message)
  // Keep serving the previous files: a failed run must never empty the shop.
  process.exitCode = 1
})
