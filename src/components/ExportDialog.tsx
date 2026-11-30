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

interface ExportDialogProps {
  open: boolean
  image: LoadedImage | null
  exporting: boolean
  onOpenChange: (open: boolean) => void
  onExport: (quality: number) => void
}

export function ExportDialog({ open, image, exporting, onOpenChange, onExport }: ExportDialogProps) {
  const [quality, setQuality] = useState(92)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="export-dialog">
        <DialogHeader>
          <DialogTitle>Export your edit</DialogTitle>
          <DialogDescription>
            Save a new JPEG at full resolution. Your original photo stays untouched.
          </DialogDescription>
        </DialogHeader>

        <div className="export-summary">
          <div>
            <span>File</span>
            <strong>{image?.name.replace(/\.[^.]+$/, '')}-edited.jpg</strong>
          </div>
          <div>
            <span>Dimensions</span>
            <strong>{image?.width} × {image?.height}</strong>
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
          <button className="button primary-button" disabled={exporting} onClick={() => onExport(quality)}>
            <Download size={17} aria-hidden="true" />
            {exporting ? 'Exporting…' : 'Export JPEG'}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
