#!/usr/bin/env node
/**
 * End-to-end check for the assistant bubble's image + history features.
 *
 * It needs a running backend and a temporary superadmin:
 *
 *   set -a; . /home/khuchinque/.config/pinsin/qa-assistant.env; set +a
 *   QA_IMAGE=apps/backend/static/1796790500164-contoh-seluruhweb.jpg \
 *     node tests/assistant-media-history-test.mjs
 *
 * Nothing is printed from the credentials. Images are deleted at the end.
 */
import { readFile } from "node:fs/promises"

const BASE = process.env.QA_BASE || "http://127.0.0.1:9000"
const EMAIL = process.env.QA_EMAIL
const PASSWORD = process.env.QA_PASSWORD
const IMAGE = process.env.QA_IMAGE || "apps/backend/static/1796790500164-contoh-seluruhweb.jpg"

if (!EMAIL || !PASSWORD) {
  console.error("QA_EMAIL and QA_PASSWORD must be set")
  process.exit(2)
}

let failures = 0
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`)
  if (!ok) failures += 1
}

async function call(path, { method = "GET", token, body } = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const type = response.headers.get("content-type") || ""
  const payload = type.includes("json") ? await response.json() : await response.arrayBuffer()
  return { status: response.status, payload, type }
}

const login = await call("/auth/user/emailpass", {
  method: "POST",
  body: { email: EMAIL, password: PASSWORD },
})
check("login", login.status === 200 && !!login.payload.token)
const token = login.payload.token

const bytes = await readFile(IMAGE)
const dataUrl = `data:image/jpeg;base64,${bytes.toString("base64")}`

const uploaded = await call("/admin/assistant/media", {
  method: "POST",
  token,
  body: { data: dataUrl, mime_type: "image/jpeg" },
})
check("upload image", uploaded.status === 201 && !!uploaded.payload.media?.id)
const mediaId = uploaded.payload.media?.id
if (!mediaId) process.exit(1)

const notImage = await call("/admin/assistant/media", {
  method: "POST",
  token,
  body: { data: Buffer.from("this is not a picture").toString("base64") },
})
check("rejects non-image bytes", notImage.status === 400)

const anonymous = await call(`/admin/assistant/media/${mediaId}`)
check("image requires login", anonymous.status === 401)

const publicPath = await call(`/static/assistant-media/${mediaId}`)
check("image is not in the public static folder", publicPath.status === 404)

const served = await call(`/admin/assistant/media/${mediaId}`, { token })
check("owner can read the image", served.status === 200 && served.type.startsWith("image/"))

const chat = await call("/admin/assistant/chat", {
  method: "POST",
  token,
  body: { message: "Gambar ini halaman apa? Apa yang perlu saya perbaiki?", media_id: mediaId },
})
check(
  "chat answers about the image",
  chat.status === 200 && typeof chat.payload.reply === "string" && chat.payload.reply.length > 20,
  `source=${chat.payload.source}`
)

const history = await call("/admin/assistant/history", { token })
const turns = history.payload.turns || []
check(
  "history stores the exchange",
  history.status === 200 && turns.length >= 2 && turns.some((t) => t.media === mediaId)
)

const followUp = await call("/admin/assistant/chat", {
  method: "POST",
  token,
  body: { message: "Ringkas dua langkah pertama tadi." },
})
check("follow-up uses the conversation", followUp.status === 200 && !!followUp.payload.reply)

const cleared = await call("/admin/assistant/history", { method: "DELETE", token })
const afterClear = await call("/admin/assistant/history", { token })
check(
  "clear removes the conversation",
  cleared.status === 200 && (afterClear.payload.turns || []).length === 0
)

const stillThere = await call(`/admin/assistant/media/${mediaId}`, { token })
check("clear keeps the image file", stillThere.status === 200)

const removed = await call(`/admin/assistant/media/${mediaId}`, { method: "DELETE", token })
const gone = await call(`/admin/assistant/media/${mediaId}`, { token })
check("image can be deleted", removed.status === 200 && gone.status === 404)

console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
