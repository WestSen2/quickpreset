import { zipSync } from 'fflate'
import { getPreset, resolveRecipe } from '@/lib/presets'
import type { EditorSettings, FilterRecipe, LoadedImage, LutData, NativeSaveResult, Preset } from '@/types/editor'

const SUPPORTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp']
const RAW_EXTENSIONS = ['cr2', 'cr3'] as const
const MAX_FILE_SIZE = 150 * 1024 * 1024
const nativeSaves = new Map<string, { resolve: () => void; reject: (error: Error) => void }>()

type RawFormat = typeof RAW_EXTENSIONS[number]
interface RawMetadata {
  decoder?: string
  make?: string
  model?: string
}

export const isRawImageFile = (file: File) => RAW_EXTENSIONS.some((extension) => file.name.toLowerCase().endsWith(`.${extension}`))

function readRawMetadata(encoded: string | null): RawMetadata {
  if (!encoded) return {}
  try {
    const binary = atob(encoded)
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as RawMetadata
  } catch {
    return {}
  }
}

async function decodeNativeRaw(file: File) {
  let response: Response
  try {
    response = await fetch('/api/decode-raw', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    })
  } catch {
    throw new Error('The desktop RAW decoder is unavailable. Restart or rebuild QuickPreset.')
  }
  if (!response.ok) {
    const message = (await response.text()).trim()
    throw new Error(message || 'LibRaw could not decode this RAW file.')
  }
  return {
    blob: await response.blob(),
    metadata: readRawMetadata(response.headers.get('X-QuickPreset-Raw-Metadata')),
  }
}

export async function loadImageFile(file: File): Promise<LoadedImage> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  const rawFormat = RAW_EXTENSIONS.find((format) => format === extension)
  if (!SUPPORTED_EXTENSIONS.includes(extension) && !rawFormat) {
    throw new Error('This file type is not supported. Choose JPEG, PNG, WebP, CR2, or CR3.')
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error('This image is over 150 MB. Choose a smaller file for the prototype.')
  }
  if (rawFormat && !window.webkit?.messageHandlers?.quickPresetSave && !window.quickPresetSave) {
    throw new Error('CR2 and CR3 decoding is currently available in the Mac and Windows desktop apps. Browser decoding is not implemented.')
  }

  let source: Blob = file
  let metadata: RawMetadata = {}
  if (rawFormat) {
    const decoded = await decodeNativeRaw(file)
    source = decoded.blob
    metadata = decoded.metadata
  }

  const url = URL.createObjectURL(source)
  const element = new Image()

  try {
    await new Promise<void>((resolve, reject) => {
      element.onload = () => resolve()
      element.onerror = () => reject(new Error(rawFormat ? 'LibRaw returned an image the editor could not open.' : 'The image could not be decoded. Try another file.'))
      element.src = url
    })
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }

  return {
    id: crypto.randomUUID(),
    url,
    name: file.name,
    width: element.naturalWidth,
    height: element.naturalHeight,
    size: file.size,
    element,
    ...(rawFormat ? {
      sourceFormat: rawFormat as RawFormat,
      decoder: metadata.decoder ?? 'LibRaw 0.22.3',
      cameraMake: metadata.make,
      cameraModel: metadata.model,
    } : {}),
  }
}

const clampChannel = (value: number) => Math.min(255, Math.max(0, value))

function applyFilters(context: CanvasRenderingContext2D, width: number, height: number, recipe: FilterRecipe) {
  if (recipe.brightness === 100 && recipe.contrast === 100 && recipe.saturation === 100 && recipe.sepia === 0 && recipe.hue === 0) return

  const pixels = context.getImageData(0, 0, width, height)
  const source = pixels.data
  const brightness = recipe.brightness / 100
  const contrast = recipe.contrast / 100
  const saturation = recipe.saturation / 100
  const sepia = recipe.sepia / 100
  const angle = recipe.hue * Math.PI / 180
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)

  for (let pixel = 0; pixel < source.length; pixel += 4) {
    let red = source[pixel] * brightness
    let green = source[pixel + 1] * brightness
    let blue = source[pixel + 2] * brightness

    red = (red - 127.5) * contrast + 127.5
    green = (green - 127.5) * contrast + 127.5
    blue = (blue - 127.5) * contrast + 127.5

    if (saturation !== 1) {
      const nextRed = (0.213 + 0.787 * saturation) * red + (0.715 - 0.715 * saturation) * green + (0.072 - 0.072 * saturation) * blue
      const nextGreen = (0.213 - 0.213 * saturation) * red + (0.715 + 0.285 * saturation) * green + (0.072 - 0.072 * saturation) * blue
      blue = (0.213 - 0.213 * saturation) * red + (0.715 - 0.715 * saturation) * green + (0.072 + 0.928 * saturation) * blue
      red = nextRed
      green = nextGreen
    }

    if (sepia !== 0) {
      const nextRed = red + ((0.393 * red + 0.769 * green + 0.189 * blue) - red) * sepia
      const nextGreen = green + ((0.349 * red + 0.686 * green + 0.168 * blue) - green) * sepia
      blue += ((0.272 * red + 0.534 * green + 0.131 * blue) - blue) * sepia
      red = nextRed
      green = nextGreen
    }

    if (angle !== 0) {
      const nextRed = (0.213 + cosine * 0.787 - sine * 0.213) * red + (0.715 - cosine * 0.715 - sine * 0.715) * green + (0.072 - cosine * 0.072 + sine * 0.928) * blue
      const nextGreen = (0.213 - cosine * 0.213 + sine * 0.143) * red + (0.715 + cosine * 0.285 + sine * 0.140) * green + (0.072 - cosine * 0.072 - sine * 0.283) * blue
      blue = (0.213 - cosine * 0.213 - sine * 0.787) * red + (0.715 - cosine * 0.715 + sine * 0.715) * green + (0.072 + cosine * 0.928 + sine * 0.072) * blue
      red = nextRed
      green = nextGreen
    }

    source[pixel] = Math.round(clampChannel(red))
    source[pixel + 1] = Math.round(clampChannel(green))
    source[pixel + 2] = Math.round(clampChannel(blue))
  }
  context.putImageData(pixels, 0, 0)
}

function isLinearCurve(curve: number[]) {
  return curve.every((value, index) => Math.abs(value - (index === 4 ? 255 : index * 64)) < 0.001)
}

function applyToneCurve(context: CanvasRenderingContext2D, width: number, height: number, curve: number[]) {
  if (isLinearCurve(curve)) return
  const lookup = new Uint8Array(256)
  for (let input = 0; input < 256; input += 1) {
    const segment = Math.min(3, Math.floor(input / 64))
    const fraction = (input - segment * 64) / 64
    lookup[input] = Math.round(clampChannel(curve[segment] + (curve[segment + 1] - curve[segment]) * fraction))
  }
  const pixels = context.getImageData(0, 0, width, height)
  const source = pixels.data
  for (let pixel = 0; pixel < source.length; pixel += 4) {
    source[pixel] = lookup[source[pixel]]
    source[pixel + 1] = lookup[source[pixel + 1]]
    source[pixel + 2] = lookup[source[pixel + 2]]
  }
  context.putImageData(pixels, 0, 0)
}

function applyLut(context: CanvasRenderingContext2D, width: number, height: number, lut: LutData, amount: number) {
  const pixels = context.getImageData(0, 0, width, height)
  const source = pixels.data
  const size = lut.size
  const table = lut.data
  const max = size - 1
  const mix = (from: number, to: number, fraction: number) => from + (to - from) * fraction

  for (let pixel = 0; pixel < source.length; pixel += 4) {
    const red = source[pixel] / 255 * max
    const green = source[pixel + 1] / 255 * max
    const blue = source[pixel + 2] / 255 * max
    const x0 = Math.floor(red)
    const y0 = Math.floor(green)
    const z0 = Math.floor(blue)
    const x1 = Math.min(max, x0 + 1)
    const y1 = Math.min(max, y0 + 1)
    const z1 = Math.min(max, z0 + 1)
    const xf = red - x0
    const yf = green - y0
    const zf = blue - z0

    const index = (x: number, y: number, z: number, channel: number) => ((z * size * size + y * size + x) * 3) + channel
    for (let channel = 0; channel < 3; channel++) {
      const c00 = mix(table[index(x0, y0, z0, channel)], table[index(x1, y0, z0, channel)], xf)
      const c10 = mix(table[index(x0, y1, z0, channel)], table[index(x1, y1, z0, channel)], xf)
      const c01 = mix(table[index(x0, y0, z1, channel)], table[index(x1, y0, z1, channel)], xf)
      const c11 = mix(table[index(x0, y1, z1, channel)], table[index(x1, y1, z1, channel)], xf)
      const c0 = mix(c00, c10, yf)
      const c1 = mix(c01, c11, zf)
      const transformed = mix(c0, c1, zf) * 255
      const original = source[pixel + channel]
      source[pixel + channel] = Math.round(original + (transformed - original) * amount)
    }
  }
  context.putImageData(pixels, 0, 0)
}

function renderCanvas(image: LoadedImage, settings: EditorSettings, presets: Preset[], maxDimension?: number) {
  const scale = maxDimension ? Math.min(1, maxDimension / Math.max(image.width, image.height)) : 1
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Your system could not create an image canvas.')
  context.drawImage(image.element, 0, 0, width, height)
  applyFilters(context, width, height, resolveRecipe(settings, presets))
  applyToneCurve(context, width, height, settings.curve)
  const preset = getPreset(settings.presetId, presets)
  if (preset.lut && settings.intensity > 0) applyLut(context, width, height, preset.lut, settings.intensity / 100)
  return canvas
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error('The image export could not be created.')),
      'image/jpeg',
      quality / 100,
    )
  })
}

export function createLutPreview(image: LoadedImage, settings: EditorSettings, presets: Preset[]) {
  return renderCanvas(image, settings, presets, 1400).toDataURL('image/jpeg', 0.88)
}

export interface HistogramData {
  red: number[]
  green: number[]
  blue: number[]
}

export function createHistogram(image: LoadedImage, settings: EditorSettings, presets: Preset[]): HistogramData {
  const canvas = renderCanvas(image, settings, presets, 320)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('The histogram could not be rendered.')
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  const red = Array(64).fill(0) as number[]
  const green = Array(64).fill(0) as number[]
  const blue = Array(64).fill(0) as number[]
  for (let pixel = 0; pixel < pixels.length; pixel += 4) {
    red[Math.min(63, Math.floor(pixels[pixel] / 4))] += 1
    green[Math.min(63, Math.floor(pixels[pixel + 1] / 4))] += 1
    blue[Math.min(63, Math.floor(pixels[pixel + 2] / 4))] += 1
  }
  return { red, green, blue }
}

export async function renderEditedImage(image: LoadedImage, settings: EditorSettings, presets: Preset[], quality = 92) {
  return canvasToBlob(renderCanvas(image, settings, presets), quality)
}

export async function downloadBlob(blob: Blob, filename: string) {
  const macHandler = window.webkit?.messageHandlers?.quickPresetSave
  const windowsHandler = window.quickPresetSave
  if (macHandler || windowsHandler) {
    const id = crypto.randomUUID()
    const encoded = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = () => reject(new Error('The export could not be prepared for saving.'))
      reader.readAsDataURL(blob)
    })

    if (windowsHandler) {
      const result = await windowsHandler(id, filename, encoded)
      if (!result.ok) throw new Error(result.error || 'The file could not be saved.')
      return
    }

    await new Promise<void>((resolve, reject) => {
      nativeSaves.set(id, { resolve, reject })
      window.quickPresetNativeSaveComplete = (result: NativeSaveResult) => {
        const pending = nativeSaves.get(result.id)
        if (!pending) return
        nativeSaves.delete(result.id)
        if (result.ok) pending.resolve()
        else pending.reject(new Error(result.error || 'The file could not be saved.'))
      }
      macHandler?.postMessage({ id, filename, data: encoded })
    })
    return
  }

  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const baseName = (filename: string) => filename.replace(/\.[^.]+$/, '') || 'photo'

export async function exportEditedImage(image: LoadedImage, settings: EditorSettings, presets: Preset[], quality: number) {
  const blob = await renderEditedImage(image, settings, presets, quality)
  await downloadBlob(blob, `${baseName(image.name)}-edited.jpg`)
}

export async function exportEditedImages(items: { image: LoadedImage; settings: EditorSettings }[], presets: Preset[], quality: number) {
  if (!items.length) throw new Error('There are no photos to export.')
  const files: Record<string, Uint8Array> = {}
  const usedNames = new Set<string>()
  for (const item of items) {
    const stem = baseName(item.image.name)
    let filename = `${stem}-edited.jpg`
    let suffix = 2
    while (usedNames.has(filename.toLowerCase())) {
      filename = `${stem}-edited-${suffix}.jpg`
      suffix += 1
    }
    usedNames.add(filename.toLowerCase())
    const blob = await renderEditedImage(item.image, item.settings, presets, quality)
    files[filename] = new Uint8Array(await blob.arrayBuffer())
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
  }
  const zipped = zipSync(files, { level: 0 })
  const blob = new Blob([zipped.slice().buffer as ArrayBuffer], { type: 'application/zip' })
  await downloadBlob(blob, `QuickPreset-${items.length}-photos.zip`)
}

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
