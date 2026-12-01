import type { FilterRecipe, LutData, Preset } from '@/types/editor'

const STORAGE_KEY = 'quickpreset.personal-presets.v1'
const neutral: FilterRecipe = { brightness: 100, contrast: 100, saturation: 100, sepia: 0, hue: 0 }
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const finite = (value: unknown, fallback = 0) => typeof value === 'number' && Number.isFinite(value) ? value : fallback

export interface ImportedPreset {
  preset: Preset
  warnings: string[]
}

function normalizeLut(value: unknown): LutData | undefined {
  if (!value || typeof value !== 'object') return undefined
  const candidate = value as Partial<LutData>
  const size = finite(candidate.size)
  if (!Number.isInteger(size) || size < 2 || size > 64 || !Array.isArray(candidate.data)) return undefined
  if (candidate.data.length !== size * size * size * 3) return undefined
  const data = candidate.data.map((entry) => clamp(finite(entry), 0, 1))
  return { size, data }
}

export function normalizePreset(value: unknown, preserveId = false): Preset {
  if (!value || typeof value !== 'object') throw new Error('The preset does not contain a valid preset object.')
  const candidate = value as Partial<Preset>
  const recipe = candidate.recipe ?? neutral
  const name = typeof candidate.name === 'string' && candidate.name.trim() ? candidate.name.trim() : 'Imported preset'
  return {
    id: preserveId && typeof candidate.id === 'string' ? candidate.id : `custom-${crypto.randomUUID()}`,
    name,
    description: typeof candidate.description === 'string' ? candidate.description : 'Imported personal preset',
    category: typeof candidate.category === 'string' && candidate.category.trim() ? candidate.category : 'My presets',
    swatch: typeof candidate.swatch === 'string' ? candidate.swatch : 'linear-gradient(135deg, #79846d, #c0a37e)',
    recipe: {
      brightness: clamp(finite(recipe.brightness, 100), 0, 300),
      contrast: clamp(finite(recipe.contrast, 100), 0, 300),
      saturation: clamp(finite(recipe.saturation, 100), 0, 300),
      sepia: clamp(finite(recipe.sepia), 0, 100),
      hue: clamp(finite(recipe.hue), -180, 180),
    },
    curve: Array.isArray(candidate.curve) && candidate.curve.length === 5
      ? candidate.curve.map((entry) => clamp(finite(entry), 0, 255))
      : undefined,
    lut: normalizeLut(candidate.lut),
    custom: true,
    favorite: Boolean(candidate.favorite),
  }
}

export function loadPersonalPresets(): Preset[] {
  try {
    const nativePresets = window.quickPresetNativePresets
    const parsed: unknown = Array.isArray(nativePresets)
      ? nativePresets
      : JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.map((preset) => normalizePreset(preset, true))
  } catch {
    return []
  }
}

export function savePersonalPresets(presets: Preset[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets))
  window.webkit?.messageHandlers?.quickPresetStorage?.postMessage({ presets })
  if (window.quickPresetStorage) {
    void window.quickPresetStorage(JSON.stringify(presets)).catch(() => undefined)
  }
}

export function presetFilePayload(preset: Preset) {
  return JSON.stringify({ kind: 'quickpreset-preset', version: 1, preset }, null, 2)
}

function encodeBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192))
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function decodeBase64Url(value: string) {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/')
  const binary = atob(base64 + '='.repeat((4 - base64.length % 4) % 4))
  return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)))
}

export function createShareCode(preset: Preset) {
  return `QP1.${encodeBase64Url(presetFilePayload(preset))}`
}

function parseXmp(text: string, filename: string): ImportedPreset {
  const document = new DOMParser().parseFromString(text, 'application/xml')
  if (document.querySelector('parsererror')) throw new Error('The XMP file is not valid XML.')
  const values = new Map<string, string>()
  for (const element of Array.from(document.getElementsByTagName('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      if (!values.has(attribute.localName)) values.set(attribute.localName, attribute.value)
    }
  }
  const number = (name: string) => values.has(name) ? Number(values.get(name)) : Number.NaN
  const exposure = Number.isFinite(number('Exposure2012')) ? number('Exposure2012') : 0
  const contrast = finite(number('Contrast2012'))
  const saturation = finite(number('Saturation'))
  const vibrance = finite(number('Vibrance')) * 0.5
  const temperature = clamp((finite(number('Temperature'), 5500) - 5500) * 0.005, -20, 30)
  const tint = clamp(finite(number('Tint')) * 0.12, -20, 20)
  const name = values.get('Name') || filename.replace(/\.[^.]+$/, '')
  const ignored = ['Highlights2012', 'Shadows2012', 'Whites2012', 'Blacks2012', 'Clarity2012', 'Texture', 'Dehaze', 'HueSatLuminance'].filter((key) => values.has(key))

  return {
    preset: normalizePreset({
      name,
      description: 'Imported from Adobe XMP with supported core controls',
      category: 'Imported',
      recipe: {
        brightness: clamp(100 * Math.pow(2, exposure), 25, 300),
        contrast: clamp(100 + contrast, 0, 200),
        saturation: clamp(100 + saturation + vibrance, 0, 200),
        sepia: Math.max(0, temperature),
        hue: tint - Math.max(0, temperature) * 0.3,
      },
    }),
    warnings: ignored.length ? [`Advanced XMP settings were not applied: ${ignored.join(', ')}`] : [],
  }
}

function parseCube(text: string, filename: string): ImportedPreset {
  let size = 0
  let title = ''
  let domainMin = [0, 0, 0]
  let domainMax = [1, 1, 1]
  const values: number[] = []

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim()
    if (!line) continue
    const parts = line.split(/\s+/)
    const keyword = parts[0].toUpperCase()
    if (keyword === 'LUT_3D_SIZE') size = Number(parts[1])
    else if (keyword === 'LUT_1D_SIZE') throw new Error('One-dimensional CUBE LUTs are not supported yet.')
    else if (keyword === 'TITLE') title = line.slice(5).trim().replace(/^"|"$/g, '')
    else if (keyword === 'DOMAIN_MIN') domainMin = parts.slice(1, 4).map(Number)
    else if (keyword === 'DOMAIN_MAX') domainMax = parts.slice(1, 4).map(Number)
    else if (parts.length === 3 && parts.every((part) => Number.isFinite(Number(part)))) values.push(...parts.map(Number))
  }

  if (!Number.isInteger(size) || size < 2 || size > 64) throw new Error('The CUBE LUT size must be between 2 and 64.')
  if (values.length !== size * size * size * 3) throw new Error('The CUBE file does not contain the expected number of color entries.')
  if (domainMin.some((value) => !Number.isFinite(value)) || domainMax.some((value) => !Number.isFinite(value))) throw new Error('The CUBE color domain is invalid.')

  const data = values.map((value, index) => {
    const channel = index % 3
    const range = domainMax[channel] - domainMin[channel] || 1
    return clamp((value - domainMin[channel]) / range, 0, 1)
  })

  return {
    preset: normalizePreset({
      name: title || filename.replace(/\.[^.]+$/, ''),
      description: `Imported ${size}³ 3D CUBE LUT`,
      category: 'Imported LUTs',
      recipe: neutral,
      lut: { size, data },
    }),
    warnings: [],
  }
}

export function parsePresetImport(text: string, filename = 'shared-preset'): ImportedPreset {
  const trimmed = text.trim()
  if (trimmed.startsWith('QP1.')) {
    const parsed = JSON.parse(decodeBase64Url(trimmed.slice(4)))
    return { preset: normalizePreset(parsed.preset ?? parsed), warnings: [] }
  }
  const extension = filename.split('.').pop()?.toLowerCase()
  if (extension === 'xmp' || trimmed.startsWith('<x:xmpmeta') || trimmed.startsWith('<rdf:RDF')) return parseXmp(trimmed, filename)
  if (extension === 'cube' || trimmed.includes('LUT_3D_SIZE')) return parseCube(trimmed, filename)
  const parsed = JSON.parse(trimmed)
  return { preset: normalizePreset(parsed.preset ?? parsed), warnings: [] }
}
