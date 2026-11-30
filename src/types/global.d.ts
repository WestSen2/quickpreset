import type { NativeSaveResult, Preset } from '@/types/editor'

declare global {
  interface Window {
    webkit?: {
      messageHandlers?: {
        quickPresetSave?: {
          postMessage: (message: { id: string; filename: string; data: string }) => void
        }
        quickPresetStorage?: {
          postMessage: (message: { presets: Preset[] }) => void
        }
      }
    }
    quickPresetNativePresets?: Preset[]
    quickPresetNativeSaveComplete?: (result: NativeSaveResult) => void
  }
}

export {}
