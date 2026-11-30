import { useState } from 'react'
import { Download } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { SliderControl } from '@/components/SliderControl'
import type { LoadedImage } from '@/types/editor'

export type ExportScope = 'current' | 'all'

interface ExportDialogProps {
  open: boolean
  image: LoadedImage | null
  imageCount: number
  exporting: boolean
  onOpenChange: (open: boolean) => void
  onExport: (quality: number, scope: ExportScope) => void
}

export function ExportDialog({ open, image, imageCount, exporting, onOpenChange, onExport }: ExportDialogProps) {
  const [quality, setQuality] = useState(92)
  const [scope, setScope] = useState<ExportScope>('current')
  const batch = scope === 'all' && imageCount > 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <DialogTitle>Export your {batch ? 'photos' : 'edit'}</DialogTitle>
          <DialogDescription>
            Save full-resolution JPEGs. Your original photos stay untouched.
          </DialogDescription>
        </DialogHeader>

        {imageCount > 1 && <div className="export-scope" role="radiogroup" aria-label="Export scope">
          <label className={scope === 'current' ? 'selected' : ''}><input type="radio" name="export-scope" value="current" checked={scope === 'current'} onChange={() => setScope('current')} /><span><strong>Current photo</strong><small>Export only the photo you are editing</small></span></label>
          <label className={scope === 'all' ? 'selected' : ''}><input type="radio" name="export-scope" value="all" checked={scope === 'all'} onChange={() => setScope('all')} /><span><strong>All {imageCount} photos</strong><small>Keep each photo’s settings in one ZIP</small></span></label>
        </div>}

        <div className="export-summary">
          <div>
            <span>{batch ? 'Files' : 'File'}</span>
            <strong>{batch ? `${imageCount} JPEGs in QuickPreset-${imageCount}-photos.zip` : `${image?.name.replace(/\.[^.]+$/, '')}-edited.jpg`}</strong>
          </div>
          <div>
            <span>Dimensions</span>
            <strong>{batch ? 'Original size for each photo' : `${image?.width} × ${image?.height}`}</strong>
          </div>
        </div>

        <SliderControl
          label="JPEG quality"
          value={quality}
          min={50}
          max={100}
          unit="%"
          onChange={setQuality}
        />

        <DialogFooter>
          <button className="button primary-button" disabled={exporting} onClick={() => onExport(quality, scope)}>
            <Download size={17} aria-hidden="true" />
            {exporting ? 'Exporting…' : batch ? 'Export ZIP' : 'Export JPEG'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
