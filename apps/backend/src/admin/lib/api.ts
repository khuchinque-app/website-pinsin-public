/**
 * Same-origin client for the custom admin screens.
 *
 * The dashboard authenticates with an httpOnly session cookie, so every call
 * here is a plain `fetch` with `credentials: "include"` against `/admin/...`.
 * The server enforces the role rules; these screens never decide permissions.
 */

export type ApiError = { status: number; message: string }

async function parse(response: Response) {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return { message: text }
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "content-type": "application/json" }),
    ...((options.headers as Record<string, string>) || {}),
  }

  const response = await fetch(path, {
    credentials: "include",
    ...options,
    headers,
  })
  const body = await parse(response)
  if (!response.ok) {
    const error: ApiError = {
      status: response.status,
      message:
        (body && (body.message || body.error)) ||
        `Permintaan gagal (${response.status})`,
    }
    throw error
  }
  return body as T
}

export const apiGet = <T = unknown>(path: string) => apiFetch<T>(path)

export const apiPost = <T = unknown>(path: string, body?: unknown) =>
  apiFetch<T>(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  })

export const apiDelete = <T = unknown>(path: string) =>
  apiFetch<T>(path, { method: "DELETE" })

/** Upload one image through the built-in upload route (persistent storage). */
export async function uploadImage(file: File) {
  const form = new FormData()
  form.append("files", file)
  const result = await apiFetch<{
    files: { id: string; url: string; key?: string }[]
  }>("/admin/uploads", { method: "POST", body: form })
  const uploaded = result?.files?.[0]
  if (!uploaded) throw { status: 500, message: "Upload gagal." } as ApiError
  return uploaded
}

export function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message)
  }
  return "Terjadi kesalahan."
}
