import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Aperture,
  Check,
  Download,
  Eye,
  FolderOpen,
  ImagePlus,
  LockKeyhole,
  RotateCcw,
} from 'lucide-react'
import { ExportDialog } from '@/components/ExportDialog'
import { SliderControl } from '@/components/SliderControl'
import { exportEditedImage, formatBytes, loadImageFile } from '@/lib/image'
import { DEFAULT_SETTINGS, getFilter, PRESETS } from '@/lib/presets'
import type { EditorSettings, LoadedImage } from '@/types/editor'
import './App.css'

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState<LoadedImage | null>(null)
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_SETTINGS)
  const [comparing, setComparing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const activeFilter = useMemo(() => getFilter(settings), [settings])
  const modified = settings.intensity !== 0 || settings.exposure !== 0 || settings.contrast !== 0 || settings.saturation !== 0

  useEffect(() => {
    if (!image) return
    return () => URL.revokeObjectURL(image.url)
  }, [image])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const openPicker = () => inputRef.current?.click()

  const reset = () => {
    setSettings(DEFAULT_SETTINGS)
    setComparing(false)
  }

  const openFile = async (file?: File) => {
    if (!file) return
    setLoading(true)
    setError(null)
    try {
      const loaded = await loadImageFile(file)
      setImage(loaded)
      setSettings(DEFAULT_SETTINGS)
      setToast(`${loaded.name} is ready to edit`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The image could not be opened.')
    } finally {
      setLoading(false)
    }
  }

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void openFile(event.target.files?.[0])
    event.target.value = ''
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    void openFile(event.dataTransfer.files?.[0])
  }

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
  }

  const selectPreset = (presetId: string) => {
    setSettings({ ...DEFAULT_SETTINGS, presetId, intensity: 100 })
  }

  const updateSetting = (key: keyof Omit<EditorSettings, 'presetId'>, value: number) => {
    setSettings((current) => ({ ...current, [key]: value }))
  }

  const handleExport = async (quality: number) => {
    if (!image) return
    setExporting(true)
    setError(null)
    try {
      await exportEditedImage(image, settings, quality)
      setExportOpen(false)
      setToast('Edited JPEG exported')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The export failed.')
      setExportOpen(false)
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return
      if (event.code === 'Space' && image && !exportOpen) {
        event.preventDefault()
        setComparing(true)
      }
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key.toLowerCase() === 'o') openPicker()
      if (event.key.toLowerCase() === 'e' && image) setExportOpen(true)
      if (event.key.toLowerCase() === 'r' && image) reset()
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setComparing(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [image, exportOpen])

  const stopComparing = () => setComparing(false)
  const onCompareKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter') setComparing(true)
  }

  return (
    <motion.div
      className="app-shell"
      initial={{ opacity: 0, scale: 0.995 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
    >
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={onInputChange}
      />

      <header className="app-header">
        <div className="brand" aria-label="QuickPreset home">
          <span className="brand-mark"><Aperture size={21} strokeWidth={1.8} /></span>
          <span className="brand-name">QuickPreset</span>
          <span className="preview-badge">Early preview</span>
        </div>
        <div className="header-actions">
          <button className="button quiet-button" onClick={openPicker}>
            <FolderOpen size={17} aria-hidden="true" />
            Open photo
          </button>
          <button className="icon-button" aria-label="Reset all adjustments" title="Reset all adjustments (R)" disabled={!image || !modified} onClick={reset}>
            <RotateCcw size={17} aria-hidden="true" />
          </button>
          <button className="button primary-button" disabled={!image} onClick={() => setExportOpen(true)}>
            <Download size={17} aria-hidden="true" />
            Export
          </button>
        </div>
      </header>

      <main className="workspace">
        <aside className="panel preset-panel" aria-label="Preset library">
          <div className="panel-heading">
            <div>
              <h2>Presets</h2>
              <p>Eight starting points</p>
            </div>
          </div>
          <div className="preset-list">
            {PRESETS.map((preset) => {
              const selected = settings.presetId === preset.id && settings.intensity > 0
              return (
                <button
                  key={preset.id}
                  className={`preset-card ${selected ? 'selected' : ''}`}
                  disabled={!image}
                  aria-pressed={selected}
                  title={preset.description}
                  onClick={() => selectPreset(preset.id)}
                >
                  {selected && <motion.span layoutId="preset-selection" className="preset-selection" transition={{ duration: 0.2, ease: 'easeOut' }} />}
                  <span className="preset-thumbnail" style={{ background: preset.swatch }}>
                    {image && <img src={image.url} alt="" draggable={false} style={{ filter: getFilter({ ...DEFAULT_SETTINGS, presetId: preset.id, intensity: 100 }) }} />}
                  </span>
                  <span className="preset-copy">
                    <strong>{preset.name}</strong>
                    <small>{preset.description}</small>
                  </span>
                  <span className="preset-check"><Check size={13} strokeWidth={2.5} /></span>
                </button>
              )
            })}
          </div>
          <div className="privacy-note">
            <LockKeyhole size={15} aria-hidden="true" />
            <span>Your photos never leave this device.</span>
          </div>
        </aside>

        <section className="editor-stage" aria-label="Photo editor">
          <div className="stage-toolbar">
            <div className="file-heading">
              <strong>{image?.name ?? 'No photo open'}</strong>
              <span>{image ? `${image.width} × ${image.height}` : 'Drop in a JPEG, PNG, or WebP'}</span>
            </div>
            <button
              className={`compare-button ${comparing ? 'active' : ''}`}
              disabled={!image}
              aria-pressed={comparing}
              title="Hold to see the original (Space)"
              onPointerDown={() => setComparing(true)}
              onPointerUp={stopComparing}
              onPointerCancel={stopComparing}
              onPointerLeave={stopComparing}
              onKeyDown={onCompareKeyDown}
              onKeyUp={stopComparing}
              onBlur={stopComparing}
            >
              <Eye size={16} aria-hidden="true" />
              {comparing ? 'Original' : 'Hold to compare'}
            </button>
          </div>

          <div
            className={`canvas-container ${dragging ? 'is-dragging' : ''}`}
            onDragEnter={(event) => { event.preventDefault(); setDragging(true) }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
          >
            {image ? (
              <div className="image-stack">
                <AnimatePresence initial={false}>
                  <motion.div
                    className="image-layer"
                    key={comparing ? 'original' : activeFilter}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                  >
                    <img
                      className="main-image"
                      src={image.url}
                      alt={comparing ? 'Original photo' : 'Edited photo preview'}
                      draggable={false}
                      style={{ filter: comparing ? 'none' : activeFilter }}
                    />
                  </motion.div>
                </AnimatePresence>
                {comparing && <span className="original-label">Original</span>}
              </div>
            ) : (
              <motion.div className="empty-state" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.24 }}>
                <span className="empty-icon"><ImagePlus size={30} strokeWidth={1.5} /></span>
                <h1>Start with a photo</h1>
                <p>Drop an image here or choose one from your computer. The original file stays exactly as it is.</p>
                <button className="button primary-button empty-open" onClick={openPicker} disabled={loading}>
                  <FolderOpen size={18} aria-hidden="true" />
                  {loading ? 'Opening…' : 'Choose a photo'}
                </button>
                <span className="empty-formats">JPEG · PNG · WebP</span>
              </motion.div>
            )}

            <AnimatePresence>
              {dragging && (
                <motion.div className="drop-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
                  <ImagePlus size={30} />
                  <strong>Drop to open</strong>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="status-bar">
            <span><span className={`status-dot ${image ? 'ready' : ''}`} />{loading ? 'Reading image…' : image ? 'Ready' : 'Waiting for a photo'}</span>
            <span>{image ? formatBytes(image.size) : 'Local processing only'}</span>
          </div>
        </section>

        <aside className="panel adjustment-panel" aria-label="Image adjustments">
          <div className="panel-heading">
            <div>
              <h2>Fine tune</h2>
              <p>Make the look your own</p>
            </div>
          </div>
          <div className="adjustment-content">
            <div className="adjustment-group">
              <h3>Preset</h3>
              <SliderControl label="Amount" value={settings.intensity} min={0} max={100} unit="%" disabled={!image} onChange={(value) => updateSetting('intensity', value)} />
            </div>
            <div className="adjustment-group">
              <h3>Light</h3>
              <SliderControl label="Exposure" value={settings.exposure} min={-50} max={50} disabled={!image} onChange={(value) => updateSetting('exposure', value)} />
              <SliderControl label="Contrast" value={settings.contrast} min={-50} max={50} disabled={!image} onChange={(value) => updateSetting('contrast', value)} />
            </div>
            <div className="adjustment-group">
              <h3>Color</h3>
              <SliderControl label="Saturation" value={settings.saturation} min={-100} max={100} disabled={!image} onChange={(value) => updateSetting('saturation', value)} />
            </div>
          </div>
          <button className="reset-button" disabled={!image || !modified} onClick={reset}>
            <RotateCcw size={15} aria-hidden="true" />
            Reset adjustments
          </button>
        </aside>
      </main>

      <ExportDialog open={exportOpen} image={image} exporting={exporting} onOpenChange={setExportOpen} onExport={(quality) => void handleExport(quality)} />

      <AnimatePresence>
        {(toast || error) && (
          <motion.div
            className={`toast ${error ? 'error-toast' : ''}`}
            role={error ? 'alert' : 'status'}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={() => { setToast(null); setError(null) }}
          >
            {error ?? toast}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
