import type { EditorSettings, FilterRecipe, Preset } from '@/types/editor'

export const DEFAULT_CURVE = [0, 64, 128, 192, 255]

export const DEFAULT_SETTINGS: EditorSettings = {
  presetId: 'natural',
  intensity: 0,
  exposure: 0,
  contrast: 0,
  saturation: 0,
  curve: [...DEFAULT_CURVE],
}

const neutral = { brightness: 100, contrast: 100, saturation: 100, sepia: 0, hue: 0 }
const recipe = (values: Partial<FilterRecipe>): FilterRecipe => ({ ...neutral, ...values })

export const BUILT_IN_PRESETS: Preset[] = [
  { id: 'natural', name: 'Natural', description: 'A clean lift with balanced color', category: 'Natural', swatch: 'linear-gradient(135deg, #a8b69b, #d7c4a5)', recipe: recipe({ brightness: 104, contrast: 104, saturation: 105 }) },
  { id: 'bright-airy', name: 'Bright & Airy', description: 'Soft contrast and an open, light feel', category: 'Natural', swatch: 'linear-gradient(135deg, #cbd7d3, #f0d8bd)', recipe: recipe({ brightness: 114, contrast: 94, saturation: 104, sepia: 4 }) },
  { id: 'warm', name: 'Warm', description: 'Golden warmth for people and evenings', category: 'Natural', swatch: 'linear-gradient(135deg, #cf8660, #e5bd78)', recipe: recipe({ brightness: 105, contrast: 105, saturation: 108, sepia: 16, hue: -6 }) },
  { id: 'cool', name: 'Cool', description: 'Crisp tones with a restrained blue cast', category: 'Natural', swatch: 'linear-gradient(135deg, #668b9e, #b7c8cf)', recipe: recipe({ brightness: 103, contrast: 104, saturation: 96, sepia: 8, hue: 12 }) },
  { id: 'portrait-soft', name: 'Portrait Soft', description: 'Gentle contrast and flattering warmth', category: 'Portrait', swatch: 'linear-gradient(135deg, #bb8f7d, #e0bda7)', recipe: recipe({ brightness: 106, contrast: 94, saturation: 98, sepia: 9, hue: -3 }) },
  { id: 'portrait-color', name: 'Portrait Color', description: 'Clean color with a little extra presence', category: 'Portrait', swatch: 'linear-gradient(135deg, #8e7569, #d39b7c)', recipe: recipe({ brightness: 103, contrast: 107, saturation: 110, sepia: 5, hue: -2 }) },
  { id: 'wedding-glow', name: 'Wedding Glow', description: 'Light, warm tones for celebrations', category: 'Wedding', swatch: 'linear-gradient(135deg, #d5bca7, #f0ddbd)', recipe: recipe({ brightness: 110, contrast: 96, saturation: 103, sepia: 10, hue: -3 }) },
  { id: 'wedding-film', name: 'Wedding Film', description: 'Soft matte color with restrained warmth', category: 'Wedding', swatch: 'linear-gradient(135deg, #a7978c, #d4c1ae)', recipe: recipe({ brightness: 107, contrast: 88, saturation: 89, sepia: 13, hue: -4 }) },
  { id: 'family-warm', name: 'Family Warm', description: 'Friendly warmth and balanced contrast', category: 'Family', swatch: 'linear-gradient(135deg, #b68a68, #e1b788)', recipe: recipe({ brightness: 106, contrast: 101, saturation: 106, sepia: 12, hue: -5 }) },
  { id: 'baby-soft', name: 'Baby Soft', description: 'Delicate brightness and low saturation', category: 'Baby & Child', swatch: 'linear-gradient(135deg, #d6c2b8, #ead9cc)', recipe: recipe({ brightness: 112, contrast: 92, saturation: 91, sepia: 7 }) },
  { id: 'child-color', name: 'Child Color', description: 'Playful color without heavy contrast', category: 'Baby & Child', swatch: 'linear-gradient(135deg, #85ad9d, #e0b682)', recipe: recipe({ brightness: 108, contrast: 98, saturation: 115, sepia: 3 }) },
  { id: 'maternity-glow', name: 'Maternity Glow', description: 'Soft light and calm, warm color', category: 'Maternity', swatch: 'linear-gradient(135deg, #b99a8c, #dec2af)', recipe: recipe({ brightness: 109, contrast: 93, saturation: 99, sepia: 11, hue: -3 }) },
  { id: 'moody', name: 'Moody', description: 'Deeper shadows and subdued color', category: 'Creative', swatch: 'linear-gradient(135deg, #394c48, #8c7966)', recipe: recipe({ brightness: 92, contrast: 118, saturation: 82, sepia: 8, hue: -4 }) },
  { id: 'high-contrast', name: 'High Contrast', description: 'Punchy definition with vivid color', category: 'Creative', swatch: 'linear-gradient(135deg, #282b2a, #d3a76f)', recipe: recipe({ brightness: 102, contrast: 132, saturation: 106 }) },
  { id: 'soft-matte', name: 'Soft Matte', description: 'Gentle contrast with a film-like finish', category: 'Creative', swatch: 'linear-gradient(135deg, #9b8f84, #c6b9a9)', recipe: recipe({ brightness: 108, contrast: 86, saturation: 88, sepia: 12, hue: -3 }) },
  { id: 'black-white', name: 'Black & White', description: 'Monochrome with firm, clean contrast', category: 'Creative', swatch: 'linear-gradient(135deg, #303230, #d0d0c9)', recipe: recipe({ contrast: 112, saturation: 0 }) },
]

export function getPreset(id: string, presets: Preset[]) {
  return presets.find((preset) => preset.id === id) ?? BUILT_IN_PRESETS[0]
}

export function resolveRecipe(settings: EditorSettings, presets: Preset[]): FilterRecipe {
  const preset = getPreset(settings.presetId, presets)
  const amount = settings.intensity / 100
  const mix = (value: number) => 100 + (value - 100) * amount
  return {
    brightness: Math.max(0, mix(preset.recipe.brightness) * (1 + settings.exposure / 100)),
    contrast: Math.max(0, mix(preset.recipe.contrast) + settings.contrast),
    saturation: Math.max(0, mix(preset.recipe.saturation) + settings.saturation),
    sepia: preset.recipe.sepia * amount,
    hue: preset.recipe.hue * amount,
  }
}

export function getFilter(settings: EditorSettings, presets: Preset[]) {
  const resolved = resolveRecipe(settings, presets)
  return `brightness(${resolved.brightness.toFixed(2)}%) contrast(${resolved.contrast.toFixed(2)}%) saturate(${resolved.saturation.toFixed(2)}%) sepia(${resolved.sepia.toFixed(2)}%) hue-rotate(${resolved.hue.toFixed(2)}deg)`
}

export function createPresetFromSettings(name: string, category: string, settings: EditorSettings, presets: Preset[]): Preset {
  const source = getPreset(settings.presetId, presets)
  return {
    id: `custom-${crypto.randomUUID()}`,
    name: name.trim(),
    description: source.lut ? `Personal ${source.lut.size}³ LUT preset` : 'Personal preset saved from your adjustments',
    category,
    swatch: source.swatch,
    recipe: resolveRecipe(settings, presets),
    curve: [...settings.curve],
    lut: source.lut,
    custom: true,
    favorite: false,
  }
}
