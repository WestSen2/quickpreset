import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent, KeyboardEvent as ReactKeyboardEvent, SetStateAction } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Aperture, Check, Copy, Download, Eye, FolderOpen, ImagePlus, Import, LockKeyhole, MoreHorizontal, Plus, RotateCcw, Save, Search, Star, X } from 'lucide-react'
import { ExportDialog } from '@/components/ExportDialog'
import type { ExportScope } from '@/components/ExportDialog'
import { Histogram } from '@/components/Histogram'
import { ImportPresetDialog, ManagePresetDialog, SavePresetDialog } from '@/components/PresetDialogs'
import { SliderControl } from '@/components/SliderControl'
import { ToneCurve } from '@/components/ToneCurve'
import { createLutPreview, downloadBlob, exportEditedImage, exportEditedImages, formatBytes, isRawImageFile, loadImageFile } from '@/lib/image'
import { BUILT_IN_PRESETS, createPresetFromSettings, DEFAULT_CURVE, DEFAULT_SETTINGS, getFilter, getPreset } from '@/lib/presets'
import { loadPersonalPresets, parsePresetImport, presetFilePayload, savePersonalPresets } from '@/lib/presetIO'
import type { EditorSettings, LoadedImage, Preset } from '@/types/editor'
import './App.css'

const isCurveModified = (curve: number[]) => curve.some((value, index) => Math.abs(value - DEFAULT_CURVE[index]) > 0.001)
const curveFilterId = (imageId: string) => `quickpreset-curve-${imageId}`
const getImageFilter = (imageId: string | null, settings: EditorSettings, presets: Preset[]) => {
  const base = getFilter(settings, presets)
  return imageId && isCurveModified(settings.curve) ? `${base} url(#${curveFilterId(imageId)})` : base
}
const isModified = (settings: EditorSettings) => settings.intensity !== 0 || settings.exposure !== 0 || settings.contrast !== 0 || settings.saturation !== 0 || isCurveModified(settings.curve)

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null)
  const imagesRef = useRef<LoadedImage[]>([])
  const [images, setImages] = useState<LoadedImage[]>([])
  const [activeImageId, setActiveImageId] = useState<string | null>(null)
  const [settingsByImage, setSettingsByImage] = useState<Record<string, EditorSettings>>({})
  const [personalPresets, setPersonalPresets] = useState<Preset[]>(loadPersonalPresets)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [comparing, setComparing] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadingRaw, setLoadingRaw] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [managingPreset, setManagingPreset] = useState<Preset | null>(null)
  const [lutRender, setLutRender] = useState<{ key: string; url: string } | null>(null)
  const [lutProcessingKey, setLutProcessingKey] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const image = images.find((item) => item.id === activeImageId) ?? null
  const settings = activeImageId ? settingsByImage[activeImageId] ?? DEFAULT_SETTINGS : DEFAULT_SETTINGS
  const presets = useMemo(() => [...BUILT_IN_PRESETS, ...personalPresets], [personalPresets])
  const activePreset = getPreset(settings.presetId, presets)
  const activeFilter = useMemo(() => getImageFilter(activeImageId, settings, presets), [activeImageId, settings, presets])
  const modified = isModified(settings)
  const categories = useMemo(() => ['All', 'Favorites', 'My presets', ...Array.from(new Set(presets.map((preset) => preset.category))).sort()], [presets])
  const visiblePresets = useMemo(() => presets.filter((preset) => {
    const matchesQuery = `${preset.name} ${preset.description}`.toLowerCase().includes(query.toLowerCase())
    const matchesCategory = category === 'All' || (category === 'Favorites' && preset.favorite) || (category === 'My presets' && preset.custom) || preset.category === category
    return matchesQuery && matchesCategory
  }), [presets, query, category])
  const anyDialogOpen = exportOpen || saveOpen || importOpen || Boolean(managingPreset)
  const lutKey = image && activePreset.lut ? `${image.id}:${JSON.stringify(settings)}:${activePreset.id}` : null
  const lutProcessing = Boolean(lutKey && lutProcessingKey === lutKey)

  const setSettings = (next: SetStateAction<EditorSettings>) => {
    if (!activeImageId) return
    setSettingsByImage((current) => ({
      ...current,
      [activeImageId]: typeof next === 'function' ? next(current[activeImageId] ?? DEFAULT_SETTINGS) : next,
    }))
  }

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  useEffect(() => () => {
    for (const loaded of imagesRef.current) URL.revokeObjectURL(loaded.url)
  }, [])

  useEffect(() => {
    try {
      savePersonalPresets(personalPresets)
    } catch {
      setError('Personal presets could not be saved locally. Export important presets as JSON to keep a copy.')
    }
  }, [personalPresets])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!image || !activePreset.lut || !lutKey) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (cancelled) return
      setLutProcessingKey(lutKey)
      try {
        const url = createLutPreview(image, settings, presets)
        if (!cancelled) setLutRender({ key: lutKey, url })
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'The LUT preview could not be rendered.')
      } finally {
        if (!cancelled) setLutProcessingKey(null)
      }
    }, 60)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [image, activePreset.lut, settings, presets, lutKey])

  const openPicker = () => inputRef.current?.click()
  const reset = () => {
    setSettings(DEFAULT_SETTINGS)
    setComparing(false)
  }

  const openFiles = async (files: File[]) => {
    if (!files.length) return
    setLoading(true)
    setError(null)
    const loaded: LoadedImage[] = []
    const failures: string[] = []
    try {
      for (const file of files) {
        setLoadingRaw(isRawImageFile(file))
        try {
          loaded.push(await loadImageFile(file))
        } catch (caught) {
          failures.push(`${file.name}: ${caught instanceof Error ? caught.message : 'The image could not be opened.'}`)
        }
      }
      if (loaded.length) {
        setImages((current) => [...current, ...loaded])
        setSettingsByImage((current) => ({
          ...current,
          ...Object.fromEntries(loaded.map((item) => [item.id, { ...DEFAULT_SETTINGS }])),
        }))
        setActiveImageId(loaded[loaded.length - 1].id)
        setToast(loaded.length === 1 ? `${loaded[0].name} is ready to edit` : `${loaded.length} photos added`)
      }
      if (failures.length) setError(failures.join(' '))
    } finally {
      setLoadingRaw(false)
      setLoading(false)
    }
  }

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void openFiles(Array.from(event.target.files ?? []))
    event.target.value = ''
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    void openFiles(Array.from(event.dataTransfer.files ?? []))
  }

  const selectImage = (id: string) => {
    setActiveImageId(id)
    setComparing(false)
  }

  const removeImage = (id: string) => {
    const index = images.findIndex((item) => item.id === id)
    const target = images[index]
    if (!target) return
    const remaining = images.filter((item) => item.id !== id)
    URL.revokeObjectURL(target.url)
    setImages(remaining)
    setSettingsByImage((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
    if (activeImageId === id) setActiveImageId(remaining[Math.min(index, remaining.length - 1)]?.id ?? null)
    setToast(`${target.name} removed`)
  }

  const syncToAll = () => {
    if (!image) return
    setSettingsByImage(Object.fromEntries(images.map((item) => [item.id, { ...settings }])))
    setToast(`Look synced to all ${images.length} photos`)
  }

  const selectPreset = (presetId: string) => {
    const preset = getPreset(presetId, presets)
    setSettings({ ...DEFAULT_SETTINGS, presetId, intensity: 100, curve: preset.curve ? [...preset.curve] : [...DEFAULT_SETTINGS.curve] })
  }
  const updateSetting = (key: keyof Omit<EditorSettings, 'presetId' | 'curve'>, value: number) => setSettings((current) => ({ ...current, [key]: value }))
  const updateCurve = (curve: number[]) => setSettings((current) => ({ ...current, curve }))

  const savePreset = (name: string, presetCategory: string) => {
    const preset = createPresetFromSettings(name, presetCategory, settings, presets)
    setPersonalPresets((current) => [...current, preset])
    setSettings({ ...DEFAULT_SETTINGS, presetId: preset.id, intensity: 100, curve: [...settings.curve] })
    setSaveOpen(false)
    setToast(`${preset.name} saved to your personal presets`)
  }

  const importPreset = async (text: string, filename: string) => {
    const imported = parsePresetImport(text, filename)
    setPersonalPresets((current) => [...current, imported.preset])
    setSettings({ ...DEFAULT_SETTINGS, presetId: imported.preset.id, intensity: 100, curve: imported.preset.curve ? [...imported.preset.curve] : [...DEFAULT_SETTINGS.curve] })
    setImportOpen(false)
    setToast(imported.warnings[0] ?? `${imported.preset.name} imported`)
  }

  const updatePersonalPreset = (updated: Preset) => {
    setPersonalPresets((current) => current.map((preset) => preset.id === updated.id ? updated : preset))
    setManagingPreset(updated)
  }

  const deletePersonalPreset = (id: string) => {
    setPersonalPresets((current) => current.filter((preset) => preset.id !== id))
    setSettingsByImage((current) => Object.fromEntries(Object.entries(current).map(([imageId, value]) => [imageId, value.presetId === id ? DEFAULT_SETTINGS : value])))
    setManagingPreset(null)
    setToast('Personal preset deleted')
  }

  const exportPreset = async (preset: Preset) => {
    const safeName = preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'preset'
    await downloadBlob(new Blob([presetFilePayload(preset)], { type: 'application/json' }), `${safeName}.qpreset.json`)
    setToast(`${preset.name} exported`)
  }

  const handleExport = async (quality: number, scope: ExportScope) => {
    if (!image) return
    setExporting(true)
    setError(null)
    try {
      if (scope === 'all') {
        await exportEditedImages(images.map((item) => ({ image: item, settings: settingsByImage[item.id] ?? DEFAULT_SETTINGS })), presets, quality)
        setToast(`${images.length} full-resolution JPEGs exported in one ZIP`)
      } else {
        await exportEditedImage(image, settings, presets, quality)
        setToast('Edited JPEG exported')
      }
      setExportOpen(false)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'The export failed.'
      setExportOpen(false)
      if (message === 'Save cancelled') setToast('Export cancelled')
      else setError(message)
    } finally {
      setExporting(false)
    }
  }

  useEffect(() => {
    const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'))
    const resetActiveImage = () => {
      if (!activeImageId) return
      setSettingsByImage((current) => ({ ...current, [activeImageId]: DEFAULT_SETTINGS }))
      setComparing(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return
      if (event.code === 'Space' && image && !anyDialogOpen) {
        event.preventDefault()
        setComparing(true)
      }
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key.toLowerCase() === 'o') openPicker()
      if (event.key.toLowerCase() === 'e' && image) setExportOpen(true)
      if (event.key.toLowerCase() === 'r' && image) resetActiveImage()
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
  }, [image, anyDialogOpen, activeImageId])

  const stopComparing = () => setComparing(false)
  const onCompareKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter') setComparing(true)
  }
  const currentLutRender = lutKey && lutRender?.key === lutKey ? lutRender.url : null
  const previousLutPreview = image && lutRender?.key.startsWith(`${image.id}:`) ? lutRender.url : null
  const displayedPreview = activePreset.lut ? currentLutRender ?? previousLutPreview ?? image?.url : image?.url
  const displayedFilter = activePreset.lut ? 'none' : activeFilter
  const previewKey = comparing ? `${image?.id}-original` : activePreset.lut ? `${image?.id}-lut` : `${image?.id}-standard`

  return (
    <motion.div className="app-shell" initial={{ opacity: 0, scale: 0.995 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
      <input ref={inputRef} className="visually-hidden" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.cr2,.cr3,image/jpeg,image/png,image/webp,image/x-canon-cr2,image/x-canon-cr3" onChange={onInputChange} />
      <svg className="filter-definitions" aria-hidden="true">
        <defs>{images.map((item) => {
          const itemCurve = (settingsByImage[item.id] ?? DEFAULT_SETTINGS).curve
          const tableValues = itemCurve.map((value) => (value / 255).toFixed(4)).join(' ')
          return <filter id={curveFilterId(item.id)} key={item.id} colorInterpolationFilters="sRGB"><feComponentTransfer><feFuncR type="table" tableValues={tableValues} /><feFuncG type="table" tableValues={tableValues} /><feFuncB type="table" tableValues={tableValues} /></feComponentTransfer></filter>
        })}</defs>
      </svg>

      <header className="app-header">
        <div className="brand" aria-label="QuickPreset home">
          <span className="brand-mark"><Aperture size={21} strokeWidth={1.8} /></span>
          <span className="brand-name">QuickPreset</span>
          <span className="preview-badge">Desktop prototype</span>
        </div>
        <div className="header-actions">
          <button className="button quiet-button" onClick={openPicker}><FolderOpen size={17} />{images.length ? 'Add photos' : 'Open photo'}</button>
          <button className="icon-button" aria-label="Reset all adjustments" title="Reset all adjustments (R)" disabled={!image || !modified} onClick={reset}><RotateCcw size={17} /></button>
          <button className="button primary-button" disabled={!image} onClick={() => setExportOpen(true)}><Download size={17} />Export</button>
        </div>
      </header>

      <main className="workspace">
        <aside className="panel preset-panel" aria-label="Preset library">
          <div className="panel-heading preset-panel-heading">
            <div><h2>Presets</h2><p>{BUILT_IN_PRESETS.length} built-in · {personalPresets.length} personal</p></div>
            <div className="panel-heading-actions">
              <button className="small-icon-button" aria-label="Import preset" title="Import preset" onClick={() => setImportOpen(true)}><Import size={15} /></button>
              <button className="small-icon-button" aria-label="Save current as preset" title="Save current as preset" disabled={!image} onClick={() => setSaveOpen(true)}><Save size={15} /></button>
            </div>
          </div>
          <div className="preset-tools">
            <label className="preset-search"><Search size={14} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search presets" aria-label="Search presets" /></label>
            <select className="category-select" value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Preset category">{categories.map((item) => <option key={item}>{item}</option>)}</select>
          </div>
          <div className="preset-list">
            {visiblePresets.map((preset) => {
              const selected = settings.presetId === preset.id && settings.intensity > 0
              return (
                <div className={`preset-card-wrapper ${selected ? 'selected' : ''}`} key={preset.id}>
                  <button className="preset-card" disabled={!image} aria-pressed={selected} title={preset.description} onClick={() => selectPreset(preset.id)}>
                    {selected && <motion.span layoutId="preset-selection" className="preset-selection" transition={{ duration: 0.2, ease: 'easeOut' }} />}
                    <span className="preset-thumbnail" style={{ background: preset.swatch }}>
                      {image && !preset.lut && <img src={image.url} alt="" draggable={false} style={{ filter: getFilter({ ...DEFAULT_SETTINGS, presetId: preset.id, intensity: 100 }, presets) }} />}
                    </span>
                    <span className="preset-copy"><strong>{preset.name}</strong><small>{preset.description}</small><em>{preset.category}{preset.lut ? ' · LUT' : ''}</em></span>
                    {preset.favorite ? <Star className="preset-favorite" size={13} fill="currentColor" /> : <span className="preset-check"><Check size={13} /></span>}
                  </button>
                  {preset.custom && <button className="preset-manage-button" aria-label={`Manage ${preset.name}`} title={`Manage ${preset.name}`} onClick={() => setManagingPreset(preset)}><MoreHorizontal size={15} /></button>}
                </div>
              )
            })}
            {visiblePresets.length === 0 && <p className="preset-empty">No presets match this search.</p>}
          </div>
          <div className="privacy-note"><LockKeyhole size={15} /><span>Your photos and presets stay on this device.</span></div>
        </aside>

        <section className="editor-stage" aria-label="Photo editor">
          <div className="stage-toolbar">
            <div className="file-heading"><strong>{image?.name ?? 'No photo open'}</strong><span title={image?.decoder}>{image ? `${image.width} × ${image.height}${image.sourceFormat ? ' · Decoded RAW' : ''}` : 'Drop in JPEG, PNG, WebP, or RAW photos'}</span></div>
            <button className={`compare-button ${comparing ? 'active' : ''}`} disabled={!image} aria-pressed={comparing} title="Hold to see the original (Space)" onPointerDown={() => setComparing(true)} onPointerUp={stopComparing} onPointerCancel={stopComparing} onPointerLeave={stopComparing} onKeyDown={onCompareKeyDown} onKeyUp={stopComparing} onBlur={stopComparing}><Eye size={16} />{comparing ? 'Original' : 'Hold to compare'}</button>
          </div>

          <div className={`canvas-container ${dragging ? 'is-dragging' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDragging(true) }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false) }} onDrop={onDrop}>
            {image ? (
              <div className="image-stack">
                <AnimatePresence initial={false}>
                  <motion.div className="image-layer" key={previewKey} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16, ease: 'easeOut' }}>
                    <img className="main-image" src={displayedPreview} alt={comparing ? 'Original photo' : 'Edited photo preview'} draggable={false} style={{ filter: comparing ? 'none' : displayedFilter }} />
                  </motion.div>
                </AnimatePresence>
                {comparing && <span className="original-label">Original</span>}
                {lutProcessing && <span className="rendering-label">Applying LUT…</span>}
              </div>
            ) : (
              <motion.div className="empty-state" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.24 }}>
                <span className="empty-icon"><ImagePlus size={30} strokeWidth={1.5} /></span>
                <h1>Start with a photo</h1>
                <p>Drop images here or choose them from your computer. Your original files stay exactly as they are.</p>
                <button className="button primary-button empty-open" onClick={openPicker} disabled={loading}><FolderOpen size={18} />{loadingRaw ? 'Decoding RAW…' : loading ? 'Opening…' : 'Choose a photo'}</button>
                <span className="empty-formats">JPEG · PNG · WebP · CR2/CR3 in desktop app · Multiple photos</span>
              </motion.div>
            )}
            <AnimatePresence>{dragging && <motion.div className="drop-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}><ImagePlus size={30} /><strong>Drop to add photos</strong></motion.div>}</AnimatePresence>
          </div>

          {images.length > 0 && <div className="filmstrip" aria-label="Photo filmstrip">
            <div className="filmstrip-toolbar">
              <span>{images.length} {images.length === 1 ? 'photo' : 'photos'}</span>
              <div>
                <button className="filmstrip-action" disabled={images.length < 2} onClick={syncToAll} title="Copy this photo’s preset and adjustments to every photo"><Copy size={13} />Sync to all</button>
                <button className="filmstrip-action" onClick={openPicker}><Plus size={13} />Add</button>
              </div>
            </div>
            <div className="filmstrip-items">
              {images.map((item, index) => {
                const itemSettings = settingsByImage[item.id] ?? DEFAULT_SETTINGS
                const itemPreset = getPreset(itemSettings.presetId, presets)
                return <div className={`filmstrip-item ${item.id === activeImageId ? 'active' : ''}`} key={item.id}>
                  <button className="filmstrip-select" aria-label={`Edit photo ${index + 1}: ${item.name}`} aria-pressed={item.id === activeImageId} onClick={() => selectImage(item.id)}>
                    <img src={item.url} alt="" draggable={false} style={{ filter: itemPreset.lut ? 'none' : getImageFilter(item.id, itemSettings, presets) }} />
                    <span>{item.name}</span>
                    {isModified(itemSettings) && <i title="Edited" />}
                  </button>
                  <button className="filmstrip-remove" aria-label={`Remove ${item.name}`} title={`Remove ${item.name}`} onClick={() => removeImage(item.id)}><X size={12} /></button>
                </div>
              })}
            </div>
          </div>}

          <div className="status-bar"><span><span className={`status-dot ${image ? 'ready' : ''}`} />{loadingRaw ? 'Decoding RAW with LibRaw…' : loading ? 'Reading images…' : lutProcessing ? 'Rendering 3D LUT…' : exporting ? 'Rendering full-resolution export…' : image ? 'Ready' : 'Waiting for a photo'}</span><span>{image ? `${formatBytes(image.size)} · ${images.length} open` : 'Local processing only'}</span></div>
        </section>

        <aside className="panel adjustment-panel" aria-label="Image adjustments">
          <div className="panel-heading"><div><h2>Fine tune</h2><p>Make the look your own</p></div></div>
          <div className="adjustment-content">
            <Histogram image={image} settings={settings} presets={presets} />
            <div className="adjustment-group"><h3>Preset</h3><SliderControl label="Amount" value={settings.intensity} min={0} max={100} unit="%" hint="Controls preset strength only. Other adjustments stay unchanged." disabled={!image} onChange={(value) => updateSetting('intensity', value)} /></div>
            <div className="adjustment-group"><h3>Light</h3><SliderControl label="Exposure" value={settings.exposure} min={-50} max={50} disabled={!image} onChange={(value) => updateSetting('exposure', value)} /><SliderControl label="Contrast" value={settings.contrast} min={-50} max={50} disabled={!image} onChange={(value) => updateSetting('contrast', value)} /></div>
            <ToneCurve value={settings.curve} disabled={!image} onChange={updateCurve} />
            <div className="adjustment-group"><h3>Color</h3><SliderControl label="Saturation" value={settings.saturation} min={-100} max={100} disabled={!image} onChange={(value) => updateSetting('saturation', value)} /></div>
          </div>
          <button className="reset-button" disabled={!image || !modified} onClick={reset}><RotateCcw size={15} />Reset adjustments</button>
        </aside>
      </main>

      <ExportDialog open={exportOpen} image={image} imageCount={images.length} exporting={exporting} onOpenChange={setExportOpen} onExport={(quality, scope) => void handleExport(quality, scope)} />
      <SavePresetDialog open={saveOpen} onOpenChange={setSaveOpen} onSave={savePreset} />
      <ImportPresetDialog open={importOpen} onOpenChange={setImportOpen} onImport={importPreset} />
      <ManagePresetDialog preset={managingPreset} onOpenChange={(open) => { if (!open) setManagingPreset(null) }} onUpdate={updatePersonalPreset} onDelete={deletePersonalPreset} onExport={(preset) => void exportPreset(preset)} />

      <AnimatePresence>{(toast || error) && <motion.div className={`toast ${error ? 'error-toast' : ''}`} role={error ? 'alert' : 'status'} initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.18, ease: 'easeOut' }} onClick={() => { setToast(null); setError(null) }}>{error ?? toast}</motion.div>}</AnimatePresence>
    </motion.div>
  )
}
