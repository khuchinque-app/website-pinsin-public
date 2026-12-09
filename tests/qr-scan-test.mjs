/**
 * QR scan test: generate the same WhatsApp confirmation QR the storefronts
 * render, decode it back with zbarimg, and compare byte-for-byte.
 *   node tests/qr-scan-test.mjs
 */
import QRCode from "qrcode"
import { execFileSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const url =
  "https://wa.me/6282115158383?text=" +
  encodeURIComponent(
    "Halo, saya ingin konfirmasi pembayaran pesanan #12.\nNama: Uji Reseller\n\nTotal transfer: Rp 474.441\n\nSaya sudah transfer / ingin konfirmasi pembayaran."
  )

const dir = mkdtempSync(join(tmpdir(), "qr-"))
const file = join(dir, "wa.png")
await QRCode.toFile(file, url, { width: 360, margin: 2 })

const decoded = execFileSync("zbarimg", ["--quiet", "--raw", file])
  .toString()
  .trim()

console.log("expected:", url)
console.log("decoded :", decoded)
if (decoded !== url) {
  console.error("QR SCAN FAILED: decoded payload does not match")
  process.exit(1)
}
console.log("QR SCAN OK (zbarimg decoded the wa.me URL byte-for-byte)")
