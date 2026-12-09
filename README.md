# PINSIN SNACK — toko online (Medusa v2, self-hosted)

Toko online kue kering/snack dengan harga grosir & eceran, pembayaran manual
(transfer bank, QRIS, WhatsApp), dan dua storefront:

| Bagian | URL di server ini | Proses |
| --- | --- | --- |
| Store API + Admin | http://SERVER:9000/app | `medusa-store-server` |
| Worker (job & subscriber) | — | `medusa-store-worker` |
| Storefront statis (tema PINSIN) | http://SERVER:8080 | nginx |
> Catatan 2026-12-08: storefront Next.js di port 8000 (`pinsin-storefront`)
> dihentikan & dinonaktifkan atas permintaan owner — situs aktif hanya
> 8080 (toko statis PINSIN) dan 9000 (Store API + Admin). Kode tetap ada di
> `apps/storefront`; hidupkan lagi dengan `sudo systemctl enable --now pinsin-storefront`.

Semua berjalan lewat systemd di VPS ini (tanpa Docker) dan otomatis hidup
setelah reboot (`systemctl is-enabled` untuk tiap unit).

## Paling penting dulu

- Kredensial admin/DB/Redis: `/root/medusa-credentials.txt` (mode 600, root).
- Login Admin: `http://SERVER:9000/app` — akun superadmin ada di file di atas.
- Akun kedua (`staff`) berperan **admin** biasa: sengaja **tidak** bisa membuka
  pembayaran, user, region, API key. Bukti: `tests/role-access-test.mjs` 13/13.
- Belum ada domain/HTTPS. Semua URL di atas masih HTTP. Lihat OPEN ISSUES di
  laporan akhir dan `docs/FIRST-DAY.md`.
- Data katalog saat ini **contoh** (`[CONTOH] …`) sampai foto & daftar produk
  asli diunggah.
- Nama bank, gambar QRIS, dan data pajak **belum diisi** — lihat
  `docs/FIRST-DAY.md`.

## Struktur

```
apps/backend            Medusa v2 (API, Admin, modul kustom, job)
apps/storefront         Next.js starter Medusa (IDR, halaman /id)
frontends/static        Storefront utama bertema PINSIN (HTML/CSS/JS)
deploy/systemd          Unit systemd (server, worker, storefront, backup)
deploy/nginx            Konfigurasi nginx (lokal + template TLS)
deploy/scripts          backup.sh, healthcheck.sh (dipasang di /usr/local/bin)
docs                    Dokumentasi operasional
scripts                 seed.mjs, test-flow.mjs
tests                   role-access-test.mjs, customer-features-test.mjs, QR
```

Skeleton lengkap: `structure.txt`.

## Perintah harian

```bash
sudo systemctl status medusa-store-server medusa-store-worker nginx
sudo journalctl -u medusa-store-server -f
sudo /usr/local/bin/pinsin-healthcheck.sh     # 0 = semua sehat
sudo /usr/local/bin/pinsin-backup.sh          # backup manual
```

## Tes yang bisa dijalankan ulang

```bash
# alur belanja lengkap (retail, MOQ, harga reseller, ongkir, order, kode unik)
PUBLISHABLE_KEY=pk_... ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/test-flow.mjs

# hak akses superadmin vs admin
SUPERADMIN_EMAIL=... SUPERADMIN_PASSWORD=... STAFF_EMAIL=... STAFF_PASSWORD=... \
  node tests/role-access-test.mjs

# konten storefront, brand, wishlist (butuh login customer)
PUBLISHABLE_KEY=pk_... node tests/customer-features-test.mjs
```

## Dokumentasi

- `docs/RUNBOOK.md` — operasi, restart, log, masalah umum.
- `docs/ROLES.md` — model hak akses & audit.
- `docs/PAYMENT-UPGRADE.md` — dari pembayaran manual ke Midtrans/Xendit.
- `docs/CUSTOM-FRONTEND.md` — storefront statis PINSIN & API yang dipakai.
- `docs/BACKUP-RESTORE.md` — backup harian + prosedur restore (sudah diuji).
- `docs/UPGRADE.md` — upgrade Medusa/Node dengan aman.
- `docs/FIRST-DAY.md` — hal yang wajib diisi sebelum jualan.
- `docs/RESEARCH.md` — versi & fakta teknis yang diverifikasi.
