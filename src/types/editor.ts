export interface FilterRecipe {
  brightness: number
  contrast: number
  saturation: number
  sepia: number
  hue: number
}

export interface Preset {
  id: string
  name: string
  description: string
  swatch: string
  recipe: FilterRecipe
}

export interface EditorSettings {
  presetId: string
  intensity: number
  exposure: number
  contrast: number
  saturation: number
}

export interface LoadedImage {
  url: string
  name: string
  width: number
  height: number
  size: number
  element: HTMLImageElement
}
