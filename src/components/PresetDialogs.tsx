import { useRef, useState } from 'react'
import { Copy, Download, Save, Star, Trash2, Upload } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { createShareCode } from '@/lib/presetIO'
import type { Preset } from '@/types/editor'

const categories = ['My presets', 'Natural', 'Portrait', 'Wedding', 'Family', 'Baby & Child', 'Maternity', 'Creative', 'Imported', 'Imported LUTs']

interface SavePresetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (name: string, category: string) => void
}

export function SavePresetDialog({ open, onOpenChange, onSave }: SavePresetDialogProps) {
  const [name, setName] = useState('My new preset')
  const [category, setCategory] = useState('My presets')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <DialogTitle>Save a personal preset</DialogTitle>
          <DialogDescription>Reuse the current recipe on this photo or any other. Your preset stays on this device.</DialogDescription>
        </DialogHeader>
        <label className="form-field">Preset name<input className="text-input" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} autoFocus /></label>
        <label className="form-field">Category<select className="text-input" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
        <DialogFooter>
          <button className="button primary-button" disabled={!name.trim()} onClick={() => onSave(name, category)}><Save size={16} />Save preset</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ImportPresetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImport: (text: string, filename: string) => Promise<void>
}

export function ImportPresetDialog({ open, onOpenChange, onImport }: ImportPresetDialogProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [shareText, setShareText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const importText = async (text: string, filename: string) => {
    setBusy(true)
    setError(null)
    try {
      await onImport(text, filename)
      setShareText('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The preset could not be imported.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="export-dialog import-dialog">
        <DialogHeader>
          <DialogTitle>Import a preset</DialogTitle>
          <DialogDescription>Use a QuickPreset JSON file, Adobe XMP, 3D CUBE LUT, or an offline QuickPreset share code.</DialogDescription>
        </DialogHeader>
        <input ref={fileRef} className="visually-hidden" type="file" accept=".json,.qpreset,.xmp,.cube" onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void file.text().then((text) => importText(text, file.name))
          event.target.value = ''
        }} />
        <button className="button quiet-button full-width" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={16} />Choose preset file</button>
        <div className="dialog-divider"><span>or paste a share code</span></div>
        <textarea className="share-input" value={shareText} onChange={(event) => setShareText(event.target.value)} placeholder="QP1…" rows={4} aria-label="Preset share code" />
        {error && <p className="form-error" role="alert">{error}</p>}
        <DialogFooter>
          <button className="button primary-button" disabled={busy || !shareText.trim()} onClick={() => void importText(shareText, 'shared-preset')}><Upload size={16} />{busy ? 'Importing…' : 'Import shared preset'}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ManagePresetDialogProps {
  preset: Preset | null
  onOpenChange: (open: boolean) => void
  onUpdate: (preset: Preset) => void
  onDelete: (id: string) => void
  onExport: (preset: Preset) => void
}

export function ManagePresetDialog(props: ManagePresetDialogProps) {
  if (!props.preset) return null
  return <ManagePresetForm key={props.preset.id} {...props} preset={props.preset} />
}

function ManagePresetForm({ preset, onOpenChange, onUpdate, onDelete, onExport }: ManagePresetDialogProps & { preset: Preset }) {
  const [name, setName] = useState(preset.name)
  const [category, setCategory] = useState(preset.category)
  const [copied, setCopied] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const shareCode = createShareCode(preset)
  const copyCode = async () => {
    await navigator.clipboard.writeText(shareCode)
    setCopied(true)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="export-dialog import-dialog">
        <DialogHeader>
          <DialogTitle>Manage personal preset</DialogTitle>
          <DialogDescription>Rename, organize, share, or export this preset. CUBE LUT data is included when sharing.</DialogDescription>
        </DialogHeader>
        <label className="form-field">Preset name<input className="text-input" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} /></label>
        <label className="form-field">Category<select className="text-input" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
        <div className="preset-manager-actions">
          <button className="button quiet-button" onClick={() => onUpdate({ ...preset, name: name.trim() || preset.name, category })}><Save size={15} />Save changes</button>
          <button className={`button quiet-button ${preset.favorite ? 'is-favorite' : ''}`} onClick={() => onUpdate({ ...preset, favorite: !preset.favorite })}><Star size={15} fill={preset.favorite ? 'currentColor' : 'none'} />{preset.favorite ? 'Favorited' : 'Favorite'}</button>
        </div>
        <textarea className="share-input" value={shareCode} readOnly rows={3} aria-label="Offline preset share code" onFocus={(event) => event.target.select()} />
        <div className="preset-manager-actions">
          <button className="button quiet-button" onClick={() => void copyCode()}><Copy size={15} />{copied ? 'Copied' : 'Copy share code'}</button>
          <button className="button quiet-button" onClick={() => onExport(preset)}><Download size={15} />Export JSON</button>
        </div>
        <DialogFooter>
          <button className="delete-button" onClick={() => {
            if (confirmDelete) onDelete(preset.id)
            else setConfirmDelete(true)
          }}><Trash2 size={15} />{confirmDelete ? 'Confirm delete' : 'Delete preset'}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
