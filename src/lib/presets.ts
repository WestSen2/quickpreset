import type { EditorSettings, Preset } from '@/types/editor'

export const DEFAULT_SETTINGS: EditorSettings = {
  presetId: 'natural',
  intensity: 0,
  exposure: 0,
  contrast: 0,
  saturation: 0,
}

export const PRESETS: Preset[] = [
  {
    id: 'natural',
    name: 'Natural',
    description: 'A clean lift with balanced color',
    swatch: 'linear-gradient(135deg, #a8b69b, #d7c4a5)',
    recipe: { brightness: 104, contrast: 104, saturation: 105, sepia: 0, hue: 0 },
  },
  {
    id: 'bright-airy',
    name: 'Bright & Airy',
    description: 'Soft contrast and an open, light feel',
    swatch: 'linear-gradient(135deg, #cbd7d3, #f0d8bd)',
    recipe: { brightness: 114, contrast: 94, saturation: 104, sepia: 4, hue: 0 },
  },
  {
    id: 'warm',
    name: 'Warm',
    description: 'Golden warmth for people and evenings',
    swatch: 'linear-gradient(135deg, #cf8660, #e5bd78)',
    recipe: { brightness: 105, contrast: 105, saturation: 108, sepia: 16, hue: -6 },
  },
  {
    id: 'cool',
    name: 'Cool',
    description: 'Crisp tones with a restrained blue cast',
    swatch: 'linear-gradient(135deg, #668b9e, #b7c8cf)',
    recipe: { brightness: 103, contrast: 104, saturation: 96, sepia: 8, hue: 12 },
  },
  {
    id: 'moody',
    name: 'Moody',
    description: 'Deeper shadows and subdued color',
    swatch: 'linear-gradient(135deg, #394c48, #8c7966)',
    recipe: { brightness: 92, contrast: 118, saturation: 82, sepia: 8, hue: -4 },
  },
  {
    id: 'high-contrast',
    name: 'High Contrast',
    description: 'Punchy definition with vivid color',
    swatch: 'linear-gradient(135deg, #282b2a, #d3a76f)',
    recipe: { brightness: 102, contrast: 132, saturation: 106, sepia: 0, hue: 0 },
  },
  {
    id: 'soft-matte',
    name: 'Soft Matte',
    description: 'Gentle contrast with a film-like finish',
    swatch: 'linear-gradient(135deg, #9b8f84, #c6b9a9)',
    recipe: { brightness: 108, contrast: 86, saturation: 88, sepia: 12, hue: -3 },
  },
  {
    id: 'black-white',
    name: 'Black & White',
    description: 'Monochrome with firm, clean contrast',
    swatch: 'linear-gradient(135deg, #303230, #d0d0c9)',
    recipe: { brightness: 100, contrast: 112, saturation: 0, sepia: 0, hue: 0 },
  },
]

export function getPreset(id: string) {
  return PRESETS.find((preset) => preset.id === id) ?? PRESETS[0]
}

export function getFilter(settings: EditorSettings) {
  const preset = getPreset(settings.presetId)
  const amount = settings.intensity / 100
  const mix = (value: number) => 100 + (value - 100) * amount
  const brightness = Math.max(0, mix(preset.recipe.brightness) * (1 + settings.exposure / 100))
  const contrast = Math.max(0, mix(preset.recipe.contrast) + settings.contrast)
  const saturation = Math.max(0, mix(preset.recipe.saturation) + settings.saturation)
  const sepia = preset.recipe.sepia * amount
  const hue = preset.recipe.hue * amount

  return `brightness(${brightness.toFixed(2)}%) contrast(${contrast.toFixed(2)}%) saturate(${saturation.toFixed(2)}%) sepia(${sepia.toFixed(2)}%) hue-rotate(${hue.toFixed(2)}deg)`
}
