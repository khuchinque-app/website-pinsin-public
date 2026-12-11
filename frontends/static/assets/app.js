/**
 * PINSIN SNACK — frontend statis Medusa (tanpa framework, tanpa build step).
 *
 * Store API + publishable API key. Data toko (hero, promo, pengumuman) dibaca
 * dari /store/storefront-content yang dikelola lewat Medusa Admin.
 * Panduan lengkap: docs/CUSTOM-FRONTEND.md
 */
(function () {
  const cfg = window.STORE_CONFIG || {}
  const API = (cfg.API_URL || "http://localhost:9000").replace(/\/$/, "")
  const CART_KEY = "pinsin_cart_id"
  const TOKEN_KEY = "pinsin_customer_token"
  const state = {
    region: null,
    cart: null,
    content: null,
    customer: null,
    wishlist: null,
  }

  const WHATSAPP = cfg.WHATSAPP_FALLBACK || "6282115158383"

  /* ------------------------------- helpers ------------------------------- */

  function headers(extra, token) {
    return Object.assign(
      {
        "content-type": "application/json",
        "x-publishable-api-key": cfg.PUBLISHABLE_KEY,
      },
      token ? { authorization: "Bearer " + token } : {},
      extra || {}
    )
  }

  async function request(path, options) {
    const opts = options || {}
    const token = opts.token || localStorage.getItem(TOKEN_KEY)
    const response = await fetch(API + path, {
      method: opts.method || "GET",
      headers: headers(opts.headers, opts.useAuth ? token : opts.token),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    })
    const text = await response.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch (e) {
      json = { raw: text }
    }
    if (!response.ok) {
      const message =
        (json && (json.message || json.error)) ||
        "Terjadi kesalahan (" + response.status + ")"
      const error = new Error(message)
      error.status = response.status
      throw error
    }
    return json
  }

  const api = request
  const authApi = (path, options) =>
    request(path, Object.assign({ useAuth: true }, options || {}))

  const idr = (amount) =>
    "Rp " + Math.round(Number(amount || 0)).toLocaleString("id-ID")

  const escapeHtml = (value) =>
    String(value == null ? "" : value).replace(/[&<>"']/g, (character) => {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[character]
    })

  function el(selector, root) {
    return (root || document).querySelector(selector)
  }

  function showError(container, message) {
    if (!container) return
    container.innerHTML = '<div class="error">' + escapeHtml(message) + "</div>"
  }

  function toast(message, isError) {
    const node = document.createElement("div")
    node.className = "note"
    node.style.position = "fixed"
    node.style.left = "50%"
    node.style.bottom = "82px"
    node.style.transform = "translateX(-50%)"
    node.style.zIndex = 60
    node.style.maxWidth = "90%"
    node.style.background = isError ? "#fdecec" : "#e6f4ec"
    node.textContent = message
    document.body.appendChild(node)
    setTimeout(() => node.remove(), 2600)
  }

  /* ------------------------------- content -------------------------------- */

  const DEFAULT_LOGO = "assets/logo-pinsin.jpg"

  /** Applies the admin "tampilan" theme (colours, font, button shape,
   * logo, favicon) to the page. Values come from /store/storefront-content,
   * which is written by the admin theme screen. */
  function applyTheme(content) {
    const theme = (content && content.theme) || {}
    const variables = theme.css_variables || {}
    const root = document.documentElement
    Object.keys(variables).forEach((name) => {
      if (variables[name]) root.style.setProperty(name, variables[name])
    })
    if (theme.favicon_url) {
      document.querySelectorAll('link[rel="icon"]').forEach((link) => {
        link.href = theme.favicon_url
      })
    }
  }

  function logoUrl() {
    return (
      (state.content && state.content.theme && state.content.theme.logo_url) ||
      DEFAULT_LOGO
    )
  }

  /** Store open/closed sign managed in the admin "toko" screen. */
  function renderStoreStatus(content) {
    if (!content || !content.is_closed) return
    if (el("#closed-banner")) return
    const banner = document.createElement("div")
    banner.id = "closed-banner"
    banner.className = "store-closed"
    banner.textContent =
      content.closed_message ||
      "Toko sedang tutup. Anda masih bisa melihat produk, tetapi pesanan baru belum bisa dibuat."
    document.body.insertBefore(banner, document.body.firstChild)
  }

  async function loadContent() {
    if (state.content) return state.content
    try {
      state.content = await api("/store/storefront-content")
    } catch (error) {
      state.content = {
        hero_slides: [],
        announcements: [],
        promo: {},
        trust_items: [
          { title: "Pengiriman Seluruh Indonesia", icon: "truck" },
          { title: "Produk Berkualitas", icon: "badge" },
          { title: "Harga Grosir", icon: "percent" },
          { title: "Pilihan Lengkap", icon: "box" },
        ],
      }
    }
    return state.content
  }

  /* ------------------------------- region -------------------------------- */

  async function getRegion() {
    if (state.region) return state.region
    const { regions } = await api("/store/regions")
    const region =
      regions.find((candidate) => candidate.currency_code === "idr") || regions[0]
    state.region = region
    return region
  }

  /* -------------------------------- cart --------------------------------- */

  async function fetchCart() {
    const id = localStorage.getItem(CART_KEY)
    if (!id) return null
    try {
      const { cart } = await api("/store/carts/" + id)
      state.cart = cart
      return cart
    } catch (error) {
      if (error.status === 404) {
        localStorage.removeItem(CART_KEY)
        return null
      }
      throw error
    }
  }

  async function createCart() {
    const region = await getRegion()
    const { cart } = await api("/store/carts", {
      method: "POST",
      body: { region_id: region.id },
    })
    localStorage.setItem(CART_KEY, cart.id)
    state.cart = cart
    return cart
  }

  async function ensureCart() {
    return (await fetchCart()) || (await createCart())
  }

  async function addToCart(variantId, quantity) {
    const cart = await ensureCart()
    await api("/store/carts/" + cart.id + "/line-items", {
      method: "POST",
      body: { variant_id: variantId, quantity: quantity },
    })
    await fetchCart()
    updateHeaderCounts()
  }

  async function updateQuantity(lineId, quantity) {
    const cart = await fetchCart()
    if (!cart) return
    if (quantity <= 0) {
      await api("/store/carts/" + cart.id + "/line-items/" + lineId, {
        method: "DELETE",
      })
    } else {
      await api("/store/carts/" + cart.id + "/line-items/" + lineId, {
        method: "POST",
        body: { quantity: quantity },
      })
    }
    await fetchCart()
    updateHeaderCounts()
  }

  const cartCount = (cart) =>
    !cart || !cart.items
      ? 0
      : cart.items.reduce((total, item) => total + item.quantity, 0)

  /* --------------------------------- auth -------------------------------- */

  async function login(email, password) {
    const { token } = await api("/auth/customer/emailpass", {
      method: "POST",
      body: { email, password },
    })
    // The registration token has no actor yet; sign in to obtain a customer
    // token that can access /store/customers/me, orders and the wishlist.
    const session = await api("/auth/customer/emailpass", {
      method: "POST",
      body: { email, password },
    })
    localStorage.setItem(TOKEN_KEY, session.token)
    await loadCustomer()
    return session.token
  }

  async function register(email, password, profile) {
    const { token } = await api("/auth/customer/emailpass/register", {
      method: "POST",
      body: { email, password },
    })
    await request("/store/customers", {
      method: "POST",
      token,
      body: Object.assign({ email }, profile || {}),
    })
    // The registration token has no actor yet; sign in to obtain a customer
    // token that can access /store/customers/me, orders and the wishlist.
    const session = await api("/auth/customer/emailpass", {
      method: "POST",
      body: { email, password },
    })
    localStorage.setItem(TOKEN_KEY, session.token)
    await loadCustomer()
    return session.token
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY)
    state.customer = null
    location.href = "index.html"
  }

  async function loadCustomer() {
    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) return null
    try {
      const { customer } = await authApi("/store/customers/me")
      state.customer = customer
      return customer
    } catch (error) {
      if (error.status === 401) localStorage.removeItem(TOKEN_KEY)
      state.customer = null
      return null
    }
  }

  /* -------------------------------- wishlist ------------------------------ */

  async function getWishlist() {
    if (!localStorage.getItem(TOKEN_KEY)) return []
    try {
      const { wishlist } = await authApi("/store/wishlist")
      state.wishlist = wishlist
      return wishlist
    } catch (error) {
      return []
    }
  }

  async function addToWishlist(productId, variantId) {
    if (!localStorage.getItem(TOKEN_KEY)) {
      toast("Masuk dulu untuk menyimpan wishlist", true)
      setTimeout(() => (location.href = "login.html?next=wishlist.html"), 900)
      return false
    }
    await authApi("/store/wishlist", {
      method: "POST",
      body: { product_id: productId, variant_id: variantId || null },
    })
    await updateHeaderCounts()
    return true
  }

  async function removeFromWishlist(itemId) {
    await authApi("/store/wishlist/" + itemId, { method: "DELETE" })
    await updateHeaderCounts()
  }

  /* --------------------------------- icons -------------------------------- */

  const icons = {
    search:
      '<svg viewBox="0 0 24 24"><path d="M10 18a8 8 0 1 1 5.3-2L21 21.7 19.7 23l-5.7-5.7A8 8 0 0 1 10 18zm0-2a6 6 0 1 0 0-12 6 6 0 0 0 0 12z"/></svg>',
    user: '<svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-4.4 0-8 2.2-8 5v3h16v-3c0-2.8-3.6-5-8-5z"/></svg>',
    heart:
      '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.3-9A5.4 5.4 0 0 1 12 6.5 5.4 5.4 0 0 1 21.3 12c-1.8 4.4-9.3 9-9.3 9z"/></svg>',
    cart: '<svg viewBox="0 0 24 24"><path d="M7 18a2 2 0 1 0 2 2 2 2 0 0 0-2-2zm10 0a2 2 0 1 0 2 2 2 2 0 0 0-2-2zM5 3H2v2h2l3.6 8.6-1.4 2.5A2 2 0 0 0 8 19h11v-2H8.4l1.1-2H18a2 2 0 0 0 1.8-1.1L22 7H6.2L5 3z"/></svg>',
    truck:
      '<svg viewBox="0 0 24 24"><path d="M3 4h11v10h2.5l2-3H22v7h-2a2 2 0 1 1-4 0H9a2 2 0 1 1-4 0H3V4zm14 9h2l1-1.5L19 11h-2v2z"/></svg>',
    badge:
      '<svg viewBox="0 0 24 24"><path d="M12 2l2.4 2.1 3.2-.3.9 3.1 2.7 1.7-1.4 2.9 1.4 2.9-2.7 1.7-.9 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.9-3.1L2.8 15.4l1.4-2.9-1.4-2.9 2.7-1.7.9-3.1 3.2.3L12 2zm-1 13.4l5-5-1.4-1.4-3.6 3.6-1.6-1.6L8 12l3 3.4z"/></svg>',
    percent:
      '<svg viewBox="0 0 24 24"><path d="M18.5 3L3 18.5 4.5 20 20 4.5 18.5 3zM6.5 4A2.5 2.5 0 1 0 9 6.5 2.5 2.5 0 0 0 6.5 4zm11 11a2.5 2.5 0 1 0 2.5 2.5 2.5 2.5 0 0 0-2.5-2.5z"/></svg>',
    box: '<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7l9-5zm0 2.3L5.7 7.8 12 11.3l6.3-3.5L12 4.3zM5 9.5v6.4l6 3.3v-6.4L5 9.5zm14 0l-6 3.3v6.4l6-3.3V9.5z"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M12 3l9 8h-3v10h-5v-6h-2v6H6V11H3l9-8z"/></svg>',
    whatsapp:
      '<svg viewBox="0 0 32 32"><path d="M16 3C9.4 3 4 8.4 4 15c0 2.1.6 4.1 1.6 5.9L4 29l8.3-1.6c1.7.9 3.6 1.4 5.7 1.4 6.6 0 12-5.4 12-12S22.6 3 16 3zm0 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-4.9 1 1-4.8-.2-.4c-1-1.6-1.5-3.4-1.5-5.3C5 9 9.9 4.9 16 4.9S27 9 27 15s-4.9 10.8-11 10.8zm6-8.1c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.1-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.6.1-.1.3-.4.5-.6.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.2-.7-1.7-1-2.3-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.2.2 2 3.2 4.9 4.4.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.6-.3z"/></svg>',
  }

  /* ------------------------------ header/footer --------------------------- */

  function renderHeader(active) {
    const header = el("#site-header")
    if (!header) return
    const content = state.content || { announcements: [] }
    const announcements = (content.announcements || []).length
      ? content.announcements
      : [
          { text: "Distributor Kue Kering • Grosir & Eceran" },
          { text: "Sejak 1985" },
          { text: "Pengiriman ke Seluruh Indonesia", icon: "truck" },
          { text: "Produk Berkualitas", icon: "badge" },
          { text: "Customer Service", icon: "user" },
        ]

    const fallbackLinks = [
      ["products.html", "Semua Produk"],
      ["products.html?kategori=Kue%20Kering", "Kue Kering"],
      ["products.html?kategori=Keripik%20%26%20Snack", "Snack"],
      ["products.html?kategori=Paket%20Hampers", "Hampers & Gift"],
      ["brands.html", "Brand"],
      ["products.html?promo=1", "Promo"],
      ["about.html", "Tentang Kami"],
    ]
    const menuItems = (content.menu && content.menu.header) || []
    const categoryLinks = menuItems.length
      ? menuItems.map((item) => [
          item.url,
          item.label,
          item.open_in_new_tab ? "_blank" : null,
        ])
      : fallbackLinks.map((link) => [link[0], link[1], null])

    const customer = state.customer
    const accountLabel = customer
      ? escapeHtml((customer.first_name || "Akun").slice(0, 10))
      : "Masuk/Daftar"

    header.innerHTML =
      '<div class="topbar"><div class="wrap">' +
      announcements
        .slice(0, 4)
        .map(
          (item) =>
            '<span class="item">' +
            (item.icon && icons[item.icon] ? icons[item.icon] : "") +
            escapeHtml(item.text) +
            "</span>"
        )
        .join("") +
      "</div></div>" +
      '<div class="site-header"><div class="wrap">' +
      '<a class="logo" href="index.html"><img src="' +
      escapeHtml(logoUrl()) +
      '" alt="PINSIN Snack" /></a>' +
      '<form class="search" action="products.html" method="get">' +
      '<input type="search" name="q" placeholder="Cari produk (contoh: nastar, soes, kue kering, snack...)" />' +
      '<button type="submit" aria-label="Cari">' +
      icons.search +
      "</button></form>" +
      '<div class="actions">' +
      '<a class="action" href="' +
      (customer ? "account.html" : "login.html") +
      '">' +
      icons.user +
      '<span class="label">' + accountLabel + "</span></a>" +
      '<a class="action" href="wishlist.html">' +
      icons.heart +
      '<span class="label">Wishlist</span><span class="count" id="wish-count">0</span></a>' +
      '<a class="action" href="cart.html">' +
      icons.cart +
      '<span class="label">Keranjang</span><span class="count" id="cart-count">0</span></a>' +
      '<button class="nav-toggle" id="nav-toggle" type="button" aria-label="Buka menu" aria-expanded="false" aria-controls="mainnav">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z"/></svg>' +
      "</button></div></div></div>" +
      '<nav class="mainnav" id="mainnav"><div class="wrap">' +
      categoryLinks
        .map(
          (link) =>
            '<a href="' +
            escapeHtml(link[0]) +
            '" class="' + (active === link[1] ? "active" : "") + '"' +
            (link[2]
              ? ' target="_blank" rel="noopener"'
              : "") +
            ">" +
            escapeHtml(link[1]) +
            "</a>"
        )
        .join("") +
      (customer
        ? '<a href="#" id="logout-link" style="margin-left:auto">Keluar</a>'
        : "") +
      "</div></nav>" +
      renderTabbar(customer)

    updateHeaderCounts()
  }

  /** Sticky bottom shortcuts on phones: Beranda, Produk, Keranjang, Akun. */
  function renderTabbar(customer) {
    const file = (location.pathname.split("/").pop() || "index.html").toLowerCase()
    const activeTab = file === "index.html"
      ? "home"
      : ["products.html", "product.html", "brands.html"].includes(file)
        ? "products"
        : ["cart.html", "checkout.html", "confirmation.html"].includes(file)
          ? "cart"
          : ["account.html", "login.html", "register.html", "wishlist.html"].includes(file)
            ? "account"
            : ""
    const item = (tab, href, icon, label, extra) =>
      '<a href="' +
      href +
      '" class="' +
      (activeTab === tab ? "active" : "") +
      '"' +
      (activeTab === tab ? ' aria-current="page"' : "") +
      ">" +
      icon +
      "<span>" +
      label +
      "</span>" +
      (extra || "") +
      "</a>"
    return (
      '<nav class="tabbar" aria-label="Navigasi cepat">' +
      item("home", "index.html", icons.home, "Beranda") +
      item("products", "products.html", icons.box, "Produk") +
      item(
        "cart",
        "cart.html",
        icons.cart,
        "Keranjang",
        '<span class="count" id="tab-cart-count">0</span>'
      ) +
      item("account", customer ? "account.html" : "login.html", icons.user, "Akun") +
      "</nav>"
    )

    const logout = el("#logout-link")
    if (logout) logout.onclick = (event) => { event.preventDefault(); logoutUser() }

    // Mobile menu: the nav is collapsed behind the hamburger below 860px.
    const navToggle = el("#nav-toggle")
    const mainnav = el("#mainnav")
    if (navToggle && mainnav) {
      const setOpen = (open) => {
        mainnav.classList.toggle("open", open)
        navToggle.setAttribute("aria-expanded", open ? "true" : "false")
        navToggle.setAttribute("aria-label", open ? "Tutup menu" : "Buka menu")
      }
      navToggle.onclick = (event) => {
        event.stopPropagation()
        setOpen(!mainnav.classList.contains("open"))
      }
      mainnav.addEventListener("click", (event) => {
        if (event.target.closest("a")) setOpen(false)
      })
      document.addEventListener("click", (event) => {
        if (!mainnav.classList.contains("open")) return
        if (event.target.closest("#mainnav, #nav-toggle")) return
        setOpen(false)
      })
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") setOpen(false)
      })
    }

    updateHeaderCounts()
  }

  function logoutUser() {
    logout()
  }

  function renderFooter() {
    const footer = el("#site-footer")
    if (!footer) return
    const content = state.content || {}
    footer.innerHTML =
      '<div class="wrap"><div class="cols">' +
      '<div><img src="' +
      escapeHtml(logoUrl()) +
      '" alt="PINSIN Snack" style="width:160px;border-radius:6px;background:#fff;padding:4px" />' +
      '<p style="margin-top:10px">' +
      escapeHtml(content.footer_note || "Distributor kue kering • Grosir & Eceran • Sejak 1985") +
      "</p></div>" +
      "<div><h4>Belanja</h4><p><a href=\"products.html\">Semua Produk</a></p><p><a href=\"products.html?kategori=Kue%20Kering\">Kue Kering</a></p><p><a href=\"products.html?kategori=Paket%20Hampers\">Hampers & Gift</a></p></div>" +
      "<div><h4>Bantuan</h4><p><a href=\"https://wa.me/" + WHATSAPP + "\" target=\"_blank\" rel=\"noopener\">WhatsApp</a></p><p><a href=\"about.html\">Tentang Kami</a></p><p><a href=\"account.html\">Akun Saya</a></p></div>" +
      "<div><h4>Pembayaran</h4><p>Transfer bank</p><p>QRIS</p><p>Konfirmasi WhatsApp</p></div>" +
      "</div>" +
      '<div class="bottom"><span>© ' + new Date().getFullYear() + " PINSIN SNACK. Semua harga dalam Rupiah.</span><span>Indonesia</span></div>" +
      "</div>"
  }

  function mountWhatsAppFloat(number) {
    if (el(".wa-float")) return
    const wa = number || WHATSAPP
    const link = document.createElement("a")
    link.className = "wa-float"
    link.target = "_blank"
    link.rel = "noopener"
    link.href =
      "https://wa.me/" +
      String(wa).replace(/[^0-9]/g, "") +
      "?text=" +
      encodeURIComponent("Halo, saya mau tanya produk kue & snack.")
    link.setAttribute("aria-label", "Hubungi via WhatsApp")
    link.innerHTML = icons.whatsapp
    document.body.appendChild(link)
  }

  function updateHeaderCounts() {
    const count = String(cartCount(state.cart))
    const cartNode = el("#cart-count")
    if (cartNode) cartNode.textContent = count
    const tabCartNode = el("#tab-cart-count")
    if (tabCartNode) tabCartNode.textContent = count
    const wishNode = el("#wish-count")
    if (wishNode) wishNode.textContent = String((state.wishlist || []).length)
  }

  async function initPage(active, options) {
    const opts = options || {}
    await loadContent()
    applyTheme(state.content)
    await loadCustomer()
    if (opts.withCart !== false) {
      try { await fetchCart() } catch (error) {}
    }
    if (localStorage.getItem(TOKEN_KEY)) {
      await getWishlist()
    }
    renderHeader(active)
    renderFooter()
    renderStoreStatus(state.content)
    mountWhatsAppFloat()
    updateHeaderCounts()
  }

  /* -------------------------------- products ----------------------------- */

  async function listProducts(params) {
    const region = await getRegion()
    const query = new URLSearchParams(
      Object.assign(
        {
          limit: "100",
          region_id: region.id,
          fields:
            "title,handle,thumbnail,*images,*variants.calculated_price,*variants,*categories,metadata,collection",
        },
        params || {}
      )
    )
    const { products } = await api("/store/products?" + query.toString())
    return products
  }

  async function getProduct(handleOrId) {
    const region = await getRegion()
    const query = new URLSearchParams({
      region_id: region.id,
      fields:
        "title,handle,thumbnail,*images,*variants.calculated_price,*variants,*categories,metadata,collection",
    })
    const { products } = await api(
      "/store/products?" + query.toString() + "&handle=" + encodeURIComponent(handleOrId)
    )
    if (products && products.length) return products[0]
    const { product } = await api(
      "/store/products/" + encodeURIComponent(handleOrId) + "?" + query.toString()
    )
    return product
  }

  function variantPrice(variant) {
    const price = variant.calculated_price
    return price
      ? price.calculated_amount
      : (variant.prices || []).find((entry) => entry.currency_code === "idr")?.amount
  }

  function productMoq(product) {
    const variant = (product.variants || [])[0] || {}
    const value = Number((variant.metadata || {}).moq)
    return Number.isFinite(value) && value > 1 ? value : 1
  }

  function productCard(product) {
    const variant = (product.variants || [])[0]
    const price = variant ? variantPrice(variant) : 0
    const brand = (product.metadata || {}).brand_name || ""
    return (
      '<a class="card" href="product.html?handle=' + encodeURIComponent(product.handle) + '">' +
      '<div class="media">' +
      (product.thumbnail
        ? '<img loading="lazy" alt="' + escapeHtml(product.title) + '" src="' + escapeHtml(product.thumbnail) + '" />'
        : "") +
      (product.collection && /terlaris/i.test(product.collection.title || "")
        ? '<span class="flag">Terlaris</span>'
        : "") +
      "</div>" +
      '<div class="body">' +
      (brand ? '<span class="brand">' + escapeHtml(brand) + "</span>" : "") +
      "<h3>" + escapeHtml(product.title) + "</h3>" +
      '<div class="price">' + idr(price) + " <small>/ box</small></div>" +
      '<div class="moq">' + ((product.variants || []).length) + " ukuran box</div>" +
      "</div></a>"
    )
  }

  /* --------------------------------- QR ---------------------------------- */

  function renderQr(target, text, size) {
    if (!target || typeof qrcode !== "function") return
    try {
      const qr = qrcode(0, "M")
      qr.addData(text)
      qr.make()
      // createImgTag's first argument is the pixel size of one module, not
      // the final image size, so derive it from the requested width.
      const requested = size || 220
      const modules = qr.getModuleCount()
      const cell = Math.max(2, Math.floor((requested - 16) / modules))
      target.innerHTML = qr.createImgTag(cell, 8)
    } catch (error) {
      target.textContent = "QR tidak dapat dibuat."
    }
  }

  /* ------------------------------ checkout -------------------------------- */

  async function setAddress(cartId, address) {
    return api("/store/carts/" + cartId, {
      method: "POST",
      body: { shipping_address: address, billing_address: address },
    })
  }

  async function getShippingOptions(cartId) {
    const { shipping_options } = await api("/store/shipping-options?cart_id=" + cartId)
    return shipping_options
  }

  async function setShippingMethod(cartId, optionId) {
    return api("/store/carts/" + cartId + "/shipping-methods", {
      method: "POST",
      body: { option_id: optionId },
    })
  }

  async function completeCart(cartId) {
    if (state.content && state.content.is_closed) {
      throw new Error(
        state.content.closed_message ||
          "Toko sedang tutup, pesanan baru belum bisa dibuat."
      )
    }
    const { payment_collection } = await api("/store/payment-collections", {
      method: "POST",
      body: { cart_id: cartId },
    })
    await api("/store/payment-collections/" + payment_collection.id + "/payment-sessions", {
      method: "POST",
      body: { provider_id: "pp_system_default" },
    })
    const result = await api("/store/carts/" + cartId + "/complete", { method: "POST" })
    return result.order || result.cart
  }

  async function getConfirmation(orderId) {
    return api("/store/order-confirmation/" + orderId)
  }

  /* ----------------------------- expose API ------------------------------ */

  window.Pinsin = {
    cfg,
    API,
    icons,
    api,
    authApi,
    idr,
    escapeHtml,
    el,
    toast,
    showError,
    loadContent,
    applyTheme,
    renderStoreStatus,
    getRegion,
    fetchCart,
    ensureCart,
    addToCart,
    updateQuantity,
    cartCount,
    renderHeader,
    renderFooter,
    mountWhatsAppFloat,
    updateHeaderCounts,
    initPage,
    listProducts,
    getProduct,
    variantPrice,
    productMoq,
    productCard,
    renderQr,
    login,
    register,
    logout,
    loadCustomer,
    getWishlist,
    addToWishlist,
    removeFromWishlist,
    setAddress,
    getShippingOptions,
    setShippingMethod,
    completeCart,
    getConfirmation,
    state,
    clearCart: () => localStorage.removeItem(CART_KEY),
    cartKey: CART_KEY,
    tokenKey: TOKEN_KEY,
  }
})()
