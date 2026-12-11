/**
 * Creates the Pusat Edukasi article DRAFTS discussed in docs/SEO-PLAN.md.
 *
 *   npx medusa exec ./src/scripts/seed-articles.ts
 *
 * Rules baked into this file:
 *   - Everything is created as a DRAFT. Nothing here publishes an article.
 *   - No author is set (a real person must be chosen in the admin screen).
 *   - No invented prices, statistics, quotes, certifications or case studies.
 *     Where an owner-only fact is needed the body contains a visible
 *     "[ISI DATA ASLI]" marker.
 *
 * Re-running is a no-op: existing slugs are skipped.
 */
import type { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  STOREFRONT_CONTENT_MODULE,
} from "../modules/storefront-content"
import type StorefrontContentService from "../modules/storefront-content/service"
import { sanitizeHtml } from "../lib/sanitize"

type Draft = {
  slug: string
  title: string
  excerpt: string
  meta_title: string
  meta_description: string
  body_html: string
}

const DRAFTS: Draft[] = [
  {
    slug: "cara-memilih-distributor-kue-kering",
    title: "Cara memilih distributor kue kering untuk toko Anda",
    excerpt:
      "Hal yang perlu dicek sebelum mengambil pasokan kue kering: kejelasan asal barang, legalitas kemasan, konsistensi stok, dan syarat pengiriman.",
    meta_title: "Cara Memilih Distributor Kue Kering untuk Toko",
    meta_description:
      "Panduan memeriksa calon distributor kue kering: legalitas, asal barang, konsistensi stok, pengemasan, dan syarat pengiriman.",
    body_html: `<p class="summary">Memilih distributor bukan hanya soal harga. Pasokan yang tidak konsisten dan kemasan yang tidak layak kirim bisa merusak kepercayaan pembeli Anda.</p>
<h2>1. Pastikan identitas usaha jelas</h2>
<p>Minta nama badan usaha, alamat, dan kontak yang bisa dihubungi. Distributor yang serius tidak keberatan menunjukkan identitas usahanya.</p>
<h2>2. Periksa informasi pada kemasan</h2>
<p>Untuk produk pangan, kemasan seharusnya mencantumkan informasi yang diwajibkan. Bila distributor mengklaim sertifikasi tertentu, minta nomor dan penerbitnya, lalu cocokkan dengan sumber resmi. Jangan meneruskan klaim yang tidak bisa dibuktikan ke pembeli Anda.</p>
<p>[ISI DATA ASLI] Tuliskan di sini dokumen legalitas yang benar-benar dimiliki pemasok Anda setelah diverifikasi.</p>
<h2>3. Uji konsistensi stok</h2>
<p>Tanyakan berapa lama biasanya pesanan diproses dan bagaimana kebijakan bila stok kosong. Untuk musim ramai seperti Lebaran, pesan lebih awal dan konfirmasi tanggal ketersediaan.</p>
<h2>4. Cek kemasan pengiriman</h2>
<p>Kue kering mudah pecah. Tanyakan apakah produk dikirim dalam toples dengan pelindung, kardus berlapis, atau kemasan lain. Bila Anda mengirim ulang ke pembeli, tambahkan lapisan pelindung yang memadai.</p>
<h2>5. Hitung total biaya, bukan hanya harga barang</h2>
<p>Masukkan ongkos kirim, biaya kemasan tambahan, dan risiko rusak ke dalam perhitungan. Harga barang yang lebih murah bisa jadi lebih mahal setelah biaya-biaya ini dijumlahkan.</p>
<h2>6. Mulai dari pesanan kecil</h2>
<p>Lakukan uji pesanan dalam jumlah kecil sebelum komitmen stok besar. Periksa kondisi barang saat tiba, kesesuaian jumlah, dan kecepatan tanggapan pemasok.</p>
<p>Pinsin Snack melayani pembelian grosir dan eceran. Untuk pertanyaan pasokan, gunakan formulir kemitraan di halaman <a href="/kemitraan-agen/">Kemitraan Agen</a>.</p>`,
  },
  {
    slug: "menghitung-margin-kue-kering-lebaran",
    title: "Menghitung margin kue kering untuk musim Lebaran",
    excerpt:
      "Rumus sederhana untuk menghitung margin per box dan laba bulanan, memakai harga beli dan harga jual Anda sendiri.",
    meta_title: "Cara Menghitung Margin Kue Kering Musim Lebaran",
    meta_description:
      "Rumus margin per box dan laba bulanan kue kering. Hitung dengan harga beli dan harga jual Anda sendiri, tanpa asumsi pasar.",
    body_html: `<p class="summary">Artikel ini hanya memakai rumus. Tidak ada angka pasar, harga, atau proyeksi penjualan yang dikarang.</p>
<h2>Rumus dasar</h2>
<ul>
<li>Laba per box = harga jual − harga beli − biaya tambahan per box.</li>
<li>Margin (%) = laba per box ÷ harga jual × 100.</li>
<li>Laba bulanan = laba per box × jumlah box terjual per bulan.</li>
</ul>
<h2>Contoh perhitungan</h2>
<p>Misalkan harga beli Rp 50.000 per box, harga jual Rp 65.000, dan biaya kemasan tambahan Rp 2.000. Laba per box = Rp 13.000. Margin = 13.000 ÷ 65.000 × 100 = 20%. Bila terjual 100 box sebulan, laba kotornya Rp 1.300.000 sebelum biaya operasional lain.</p>
<p>Angka di atas hanya contoh aritmetika, bukan harga Pinsin Snack. Gunakan angka Anda sendiri di <a href="/kemitraan-agen/#form">simulasi margin</a>.</p>
<h2>Biaya yang sering terlupa</h2>
<ul>
<li>Ongkos kirim dan biaya kirim ulang bila barang rusak.</li>
<li>Kemasan tambahan dan kartu ucapan.</li>
<li>Waktu pengemasan dan pengiriman.</li>
<li>Diskon atau komisi marketplace bila berjualan di sana.</li>
</ul>
<h2>Menentukan harga jual</h2>
<p>Banyak penjual memakai patokan markup dari harga beli. Patokan apa pun boleh, selama Anda menghitung semua biaya dan tetap kompetitif. Periksa harga pasar secara berkala; jangan menetapkan harga hanya dari satu sumber.</p>
<p>[ISI DATA ASLI] Setelah punya data penjualan sendiri, tuliskan harga beli, harga jual, dan volume aktual Anda di sini.</p>`,
  },
  {
    slug: "grosir-vs-premium",
    title: "Grosir atau premium: memilih kualitas dan kemasan kue kering",
    excerpt:
      "Perbedaan yang perlu dipertimbangkan saat memilih produk untuk dijual grosir atau sebagai hampers premium.",
    meta_title: "Grosir vs Premium: Kualitas dan Kemasan Kue Kering",
    meta_description:
      "Pertimbangan memilih kue kering grosir atau premium: target pembeli, kemasan, daya tahan, dan biaya.",
    body_html: `<p class="summary">Tidak ada jawaban tunggal. Pilihan bergantung pada pembeli yang Anda layani dan biaya yang sanggup Anda tanggung.</p>
<h2>Segmen grosir</h2>
<p>Pembeli grosir biasanya mementingkan harga per unit, konsistensi rasa, dan ketersediaan stok. Kemasan dapat lebih sederhana asalkan melindungi produk selama pengiriman.</p>
<h2>Segmen premium</h2>
<p>Pembeli premium memperhatikan tampilan, kerapian kemasan, dan kesan saat diterima. Biaya kemasan dan waktu pengemasan lebih tinggi, sehingga harga jual perlu menutup biaya tersebut.</p>
<h2>Hal yang sama pentingnya di kedua segmen</h2>
<ul>
<li>Kualitas produk yang konsisten antar pesanan.</li>
<li>Informasi produk yang jujur, termasuk isi kemasan dan berat.</li>
<li>Ketahanan produk selama pengiriman.</li>
</ul>
<h2>Cara memutuskan</h2>
<p>Mulai dari pembeli yang paling mudah Anda jangkau. Uji satu segmen dalam jumlah kecil, catat biaya sebenarnya, lalu bandingkan dengan segmen lain. Hindari mencampur klaim premium dengan produk yang belum terbukti kualitasnya.</p>
<p>[ISI DATA ASLI] Tuliskan varian kemasan yang benar-benar tersedia dan hasil uji pengiriman Anda sendiri.</p>`,
  },
  {
    slug: "pengadaan-hampers-perusahaan",
    title: "Mengatur pengadaan hampers perusahaan",
    excerpt:
      "Langkah praktis menyiapkan pesanan hampers dalam jumlah banyak: anggaran, jadwal, desain kemasan, dan distribusi.",
    meta_title: "Panduan Pengadaan Hampers Perusahaan",
    meta_description:
      "Langkah menyiapkan pengadaan hampers perusahaan: anggaran, tenggat, jumlah, kemasan, dan distribusi.",
    body_html: `<p class="summary">Pesanan korporat punya tenggat yang ketat. Semakin awal dipesan, semakin banyak pilihan yang tersedia.</p>
<h2>1. Tetapkan anggaran per paket</h2>
<p>Tentukan anggaran per penerima, termasuk kemasan dan kartu ucapan. Pisahkan anggaran produk dan anggaran pengiriman.</p>
<h2>2. Kumpulkan data penerima lebih awal</h2>
<p>Nama, alamat lengkap, dan nomor telepon penerima sering menjadi penyebab keterlambatan. Kumpulkan sebelum pesanan masuk produksi.</p>
<h2>3. Konfirmasi tenggat</h2>
<p>Tanyakan kapan pesanan harus selesai dan berapa lama pengiriman ke masing-masing kota. Sisakan waktu cadangan untuk perbaikan data alamat.</p>
<h2>4. Setujui desain kemasan</h2>
<p>Minta contoh atau cetakan percobaan sebelum produksi penuh. Periksa ejaan nama perusahaan dan logo.</p>
<h2>5. Siapkan bukti penerimaan</h2>
<p>Untuk pesanan perusahaan, kesepakatan tertulis mengenai jumlah, tenggat, dan kondisi pembayaran membantu kedua pihak.</p>
<p>Untuk pertanyaan pesanan korporat, hubungi Pinsin Snack lewat <a href="/kemitraan-agen/#form">formulir kemitraan</a>.</p>
<p>[ISI DATA ASLI] Cantumkan ketentuan pemesanan korporat yang benar-benar berlaku di Pinsin Snack.</p>`,
  },
  {
    slug: "pengemasan-kue-kering-kirim-antarpulau",
    title: "Mengemas kue kering untuk pengiriman antarpulau",
    excerpt:
      "Cara mengurangi risiko kue kering pecah saat dikirim jauh: lapisan pelindung, susunan isi, dan pemilihan kemasan.",
    meta_title: "Cara Mengemas Kue Kering untuk Kirim Antarpulau",
    meta_description:
      "Tips kemasan kue kering agar tidak pecah saat pengiriman antarpulau: lapisan pelindung, susunan, dan uji kirim.",
    body_html: `<p class="summary">Kue kering ringan tetapi rapuh. Pengemasan yang baik mengurangi keluhan dan biaya kirim ulang.</p>
<h2>Pilih wadah yang kaku</h2>
<p>Toples atau kotak kaku melindungi isi lebih baik daripada kantong plastik. Pastikan tutupnya rapat agar udara lembap tidak masuk.</p>
<h2>Isi ruang kosong</h2>
<p>Ruang kosong membuat isi bergeser. Gunakan kertas food grade atau bantalan yang bersih untuk mengisi celah.</p>
<h2>Lapisi dari luar</h2>
<p>Bungkus wadah dengan bubble wrap atau kertas tebal, lalu masukkan ke kardus yang ukurannya pas. Kardus yang terlalu besar membuat isi bergerak.</p>
<h2>Beri tanda</h2>
<p>Tulis "FRAGILE" atau "MUDAH PECAH" dan arah atas pada kardus. Ini bukan jaminan, tetapi membantu penanganan.</p>
<h2>Uji sebelum mengirim banyak</h2>
<p>Kirim satu paket percobaan ke tujuan terjauh yang biasa Anda layani. Periksa kondisi barang saat tiba, lalu sesuaikan kemasan.</p>
<p>[ISI DATA ASLI] Tuliskan hasil uji pengiriman Pinsin Snack dan jenis kemasan yang dipakai.</p>`,
  },
]

export default async function seedArticles({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const service: StorefrontContentService = container.resolve(
    STOREFRONT_CONTENT_MODULE
  )

  let created = 0
  for (const draft of DRAFTS) {
    const [existing] = await service.listContentPages({ slug: draft.slug })
    if (existing) continue

    await service.createContentPages({
      slug: draft.slug,
      title: draft.title,
      body_html: sanitizeHtml(draft.body_html),
      excerpt: draft.excerpt,
      meta_title: draft.meta_title,
      meta_description: draft.meta_description,
      page_type: "artikel",
      is_published: false,
      rank: created,
      author_name: null,
      author_role: null,
    })
    created += 1
    logger.info(`Created draft article: ${draft.slug}`)
  }

  if (!created) {
    logger.info("All draft articles already exist. Nothing to do.")
  } else {
    logger.info(`${created} draft article(s) created. Nothing was published.`)
  }

  if (!DRAFTS.length) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "No drafts defined")
  }
}
