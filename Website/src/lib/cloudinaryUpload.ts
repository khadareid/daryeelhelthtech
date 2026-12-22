import { env } from "@/config/env"
import { ensureCsrfToken } from "@/lib/csrf"
import type { RootState } from "@/Redex/store/store"
import { store } from "@/Redex/store/store"

export type UploadImageResult = {
  url: string
  secureUrl?: string
  publicId?: string
  width?: number
  height?: number
  format?: string
  bytes?: number
}

function authHeaders(): HeadersInit {
  const token = (store.getState() as RootState).userInfo?.accessToken
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

/** Preferred path: authenticated backend → Cloudinary */
export async function uploadImageViaApi(
  file: File,
  folder = "avatars"
): Promise<UploadImageResult> {
  const body = new FormData()
  body.append("file", file)
  body.append("folder", folder)
  const csrf = await ensureCsrfToken()
  const res = await fetch(`${env.apiUrl}/uploads/image`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...authHeaders(),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
    body,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json?.isSuccess === false) {
    throw new Error(json?.message || "Upload failed")
  }
  const payload = (json?.data || json?.result || json) as UploadImageResult
  return {
    ...payload,
    url: payload.secureUrl || payload.url,
  }
}

/** Optional unsigned browser upload when VITE Cloudinary vars are set */
export async function uploadImageDirectToCloudinary(
  file: File,
  folder = "avatars"
): Promise<UploadImageResult> {
  const cloud = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || "").trim()
  const preset = String(
    import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || ""
  ).trim()
  if (!cloud || !preset) {
    throw new Error("VITE_CLOUDINARY_CLOUD_NAME / UPLOAD_PRESET not set")
  }
  const body = new FormData()
  body.append("file", file)
  body.append("upload_preset", preset)
  body.append("folder", `daryeel-health/${folder}`)
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloud}/image/upload`,
    { method: "POST", body }
  )
  const json = await res.json()
  if (!res.ok) {
    throw new Error(json?.error?.message || "Cloudinary upload failed")
  }
  return {
    url: json.secure_url || json.url,
    secureUrl: json.secure_url,
    publicId: json.public_id,
    width: json.width,
    height: json.height,
    format: json.format,
    bytes: json.bytes,
  }
}

export async function uploadImage(
  file: File,
  folder = "avatars"
): Promise<UploadImageResult> {
  try {
    return await uploadImageViaApi(file, folder)
  } catch {
    return uploadImageDirectToCloudinary(file, folder)
  }
}
