import { createContext } from 'react'
import { supabase } from '../../lib/supabase'

const bucket = 'widget-studio-images'
const maxBytes = 5 * 1024 * 1024
const maxDimension = 2048

export type WidgetImage = { path: string; alt: string }
export const PendingWidgetImages = createContext<Map<string, Blob> | null>(null)

async function prepareImage(file: File) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  const mime =
    extension === 'jpg' || extension === 'jpeg'
      ? 'image/jpeg'
      : extension === 'png'
        ? 'image/png'
        : extension === 'svg'
          ? 'image/svg+xml'
          : ''
  if (!mime || (file.type && file.type !== mime))
    throw new Error('Choose a JPG, PNG, or SVG image.')
  if (file.size > maxBytes) throw new Error('Choose an image under 5 MB.')

  const url = URL.createObjectURL(file.slice(0, file.size, mime))
  try {
    const image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch {
      throw new Error('This file could not be opened as an image.')
    }
    if (!image.naturalWidth || !image.naturalHeight)
      throw new Error('This image has no dimensions.')

    const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare the image.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    // Store pixels so an uploaded SVG cannot serve active markup.
    const type = mime === 'image/jpeg' ? mime : 'image/png'
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9))
    if (!blob) throw new Error('This image could not be prepared for upload.')
    if (blob.size > maxBytes)
      throw new Error('The prepared image is over 5 MB. Try a smaller image.')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function prepareWidgetImage(
  file: File,
  userId: string,
  pageId: string,
): Promise<{ image: WidgetImage; file: Blob }> {
  if (!supabase) throw new Error('Sign in to upload images.')
  const prepared = await prepareImage(file)
  const extension = prepared.type === 'image/jpeg' ? 'jpg' : 'png'
  const path = `${userId}/${pageId}/${crypto.randomUUID()}.${extension}`
  return { image: { path, alt: file.name.replace(/\.[^.]+$/, '').slice(0, 150) }, file: prepared }
}

export async function uploadPendingWidgetImages(paths: string[], pending: Map<string, Blob>) {
  if (!supabase) throw new Error('Sign in to save images.')
  const files = [...new Set(paths)].flatMap((path) => {
    const file = pending.get(path)
    return file ? [{ path, file }] : []
  })
  for (const { path, file } of files) {
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      contentType: file.type,
      upsert: false,
    })
    if (error) throw error
    pending.delete(path)
  }
}

export async function downloadWidgetImage(path: string, signal: AbortSignal) {
  if (!supabase) throw new Error('Image storage is unavailable.')
  const { data, error } = await supabase.storage
    .from(bucket)
    .download(path, {}, { signal, cache: 'no-store' })
  if (error) throw error
  return data
}

export async function cleanupWidgetImages(userId: string, pageId: string) {
  if (!supabase) return
  const folder = `${userId}/${pageId}`
  const files: string[] = []
  let offset = 0
  const limit = 100
  while (true) {
    const { data, error } = await supabase.storage.from(bucket).list(folder, { limit, offset })
    if (error) throw error
    files.push(...data.filter((item) => item.id).map((item) => `${folder}/${item.name}`))
    if (data.length < limit) break
    offset += data.length
  }
  for (let start = 0; start < files.length; start += 100) {
    const { error } = await supabase.storage.from(bucket).remove(files.slice(start, start + 100))
    if (error) throw error
  }
}
