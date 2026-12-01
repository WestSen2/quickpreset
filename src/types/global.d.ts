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
    quickPresetPlatform?: 'windows'
    quickPresetSave?: (id: string, filename: string, data: string) => Promise<NativeSaveResult>
    quickPresetStorage?: (presetsJson: string) => Promise<{ ok: boolean; error?: string }>
    quickPresetNativePresets?: Preset[]
    quickPresetNativeSaveComplete?: (result: NativeSaveResult) => void
  }
}

export {}
