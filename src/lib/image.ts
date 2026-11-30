import { getFilter } from '@/lib/presets'
import type { EditorSettings, LoadedImage } from '@/types/editor'

const SUPPORTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp']
const MAX_FILE_SIZE = 150 * 1024 * 1024

export async function loadImageFile(file: File): Promise<LoadedImage> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    throw new Error('This preview supports JPEG, PNG, and WebP. Camera RAW decoding belongs to the desktop milestone.')
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('This image is over 150 MB. Choose a smaller file for the browser preview.')
  }

  const url = URL.createObjectURL(file)
  const element = new Image()

  try {
    await new Promise<void>((resolve, reject) => {
      element.onload = () => resolve()
      element.onerror = () => reject(new Error('The image could not be decoded. Try another file.'))
      element.src = url
    })
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }

  return {
    url,
    name: file.name,
    width: element.naturalWidth,
    height: element.naturalHeight,
    size: file.size,
    element,
  }
}

export async function exportEditedImage(image: LoadedImage, settings: EditorSettings, quality: number) {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Your browser could not create an export canvas.')

  context.filter = getFilter(settings)
  context.drawImage(image.element, 0, 0, image.width, image.height)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error('The export could not be created.')),
      'image/jpeg',
      quality / 100,
    )
  })

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  const baseName = image.name.replace(/\.[^.]+$/, '')
  anchor.href = url
  anchor.download = `${baseName}-edited.jpg`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
