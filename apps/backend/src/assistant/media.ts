import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises"
import { randomBytes } from "node:crypto"
import path from "node:path"
import { MedusaError } from "@medusajs/framework/utils"

/**
 * Pictures the admin drops into the chat bubble.
 *
 * They are NOT written to the public static folder: a screenshot of the
 * dashboard must never be reachable by an anonymous visitor. Files live in
 * `apps/backend/assistant-media/` (or ASSISTANT_MEDIA_DIR) and are served only
 * through the authenticated route `/admin/assistant/media/:id`.
 *
 * The folder is safe to delete by hand: no database row points at it, the
 * chat history keeps only the file id and a missing file is reported as such.
 * See docs/ASSISTANT.md.
 */
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024

const USER_DIR = /^[A-Za-z0-9_-]{1,64}$/
const FILE_ID = /^\d{10,16}-[a-f0-9]{12}\.(jpg|png|webp|gif)$/

type ImageType = { ext: "jpg" | "png" | "webp" | "gif"; mime: string; match: (b: Buffer) => boolean }

const TYPES: ImageType[] = [
  {
    ext: "jpg",
    mime: "image/jpeg",
    match: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  {
    ext: "png",
    mime: "image/png",
    match: (b) =>
      b.length > 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  {
    ext: "webp",
    mime: "image/webp",
    match: (b) =>
      b.length > 12 &&
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP",
  },
  {
    ext: "gif",
    mime: "image/gif",
    match: (b) => b.length > 6 && b.toString("ascii", 0, 4) === "GIF8",
  },
]

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
}

/** Root of the upload folder. Created on first use. */
export function mediaDir(): string {
  return process.env.ASSISTANT_MEDIA_DIR || path.join(process.cwd(), "assistant-media")
}

function userDir(userId: string): string {
  if (!USER_DIR.test(userId)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "User id tidak valid.")
  }
  return path.join(mediaDir(), userId)
}

function sniff(buffer: Buffer): ImageType | null {
  return TYPES.find((type) => type.match(buffer)) ?? null
}

export type SavedImage = { id: string; mime_type: string; bytes: number }

/**
 * Decodes a base64 payload the browser already shrank, verifies it really is an
 * image (magic bytes, not the declared mime type), and writes it as 0644 so the
 * Hermes bridge (a different OS user) can read it.
 */
export async function saveImage(
  userId: string,
  base64: string,
  _declaredMime?: string
): Promise<SavedImage> {
  const cleaned = base64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, "").replace(/\s+/g, "")
  if (!cleaned || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Berkas gambar tidak valid.")
  }
  const buffer = Buffer.from(cleaned, "base64")
  if (!buffer.length) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Berkas gambar kosong.")
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Ukuran gambar maksimal 6 MB."
    )
  }

  const type = sniff(buffer)
  if (!type) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Hanya gambar JPG, PNG, WEBP, atau GIF yang didukung."
    )
  }

  const dir = userDir(userId)
  await mkdir(dir, { recursive: true, mode: 0o755 })

  const id = `${Date.now()}-${randomBytes(6).toString("hex")}.${type.ext}`
  const filePath = path.join(dir, id)
  await writeFile(filePath, buffer, { mode: 0o644, flag: "wx" })

  return { id, mime_type: type.mime, bytes: buffer.length }
}

export type StoredImage = { id: string; filePath: string; mimeType: string }

/** Resolves one stored image for the owning staff member only. */
export async function readImage(userId: string, id: string): Promise<StoredImage | null> {
  if (!FILE_ID.test(id)) {
    return null
  }
  let dir: string
  try {
    dir = userDir(userId)
  } catch {
    return null
  }
  const filePath = path.join(dir, id)
  try {
    const info = await stat(filePath)
    if (!info.isFile()) {
      return null
    }
  } catch {
    return null
  }
  const mimeType = MIME_BY_EXT[id.split(".").pop() ?? ""] ?? "application/octet-stream"
  return { id, filePath, mimeType }
}

export async function loadImage(image: StoredImage): Promise<Buffer> {
  return readFile(image.filePath)
}

export async function deleteImage(userId: string, id: string): Promise<void> {
  const image = await readImage(userId, id)
  if (!image) {
    return
  }
  await unlink(image.filePath).catch(() => undefined)
}
