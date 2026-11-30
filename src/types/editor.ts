export interface FilterRecipe {
  brightness: number
  contrast: number
  saturation: number
  sepia: number
  hue: number
}

export interface LutData {
  size: number
  data: number[]
}

export interface Preset {
  id: string
  name: string
  description: string
  category: string
  swatch: string
  recipe: FilterRecipe
  curve?: number[]
  lut?: LutData
  custom?: boolean
  favorite?: boolean
}

export interface EditorSettings {
  presetId: string
  intensity: number
  exposure: number
  contrast: number
  saturation: number
  curve: number[]
}

export interface LoadedImage {
  id: string
  url: string
  name: string
  width: number
  height: number
  size: number
  element: HTMLImageElement
  sourceFormat?: 'cr2' | 'cr3'
  decoder?: string
  cameraMake?: string
  cameraModel?: string
}

export interface NativeSaveResult {
  id: string
  ok: boolean
  error: string | null
}
