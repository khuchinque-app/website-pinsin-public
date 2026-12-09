/**
 * Konfigurasi frontend statis (tanpa framework).
 * Ubah dua nilai di bawah ini setelah deploy.
 */
window.STORE_CONFIG = {
  // URL backend Medusa. "/api" berarti lewat nginx di origin yang sama
  // (lihat deploy/nginx). Untuk memanggil backend langsung, isi
  // "http://IP:9000" dan pastikan STORE_CORS memuat origin situs ini.
  API_URL: "/api",
  // Publishable API key dari Admin → Settings → Publishable API keys
  PUBLISHABLE_KEY: "pk_8656d8142395ccc7f95a3e22188d55060139883f78306ee4d3e7c179234f2577",
  // Nama toko (tampilan)
  STORE_NAME: "PINSIN SNACK",
  // Nomor WhatsApp cadangan bila pengaturan backend belum bisa dibaca
  WHATSAPP_FALLBACK: "6282115158383",
}
