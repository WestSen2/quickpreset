import { Slider } from '@/components/ui/slider'

interface SliderControlProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  unit?: string
  hint?: string
  disabled?: boolean
  onChange: (value: number) => void
}

export function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  hint,
  disabled = false,
  onChange,
}: SliderControlProps) {
  return (
    <div className="slider-control">
      <div className="slider-label-row">
        <label>{label}</label>
        <output aria-live="off">{value > 0 && unit !== '%' ? '+' : ''}{value}{unit}</output>
      </div>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={[value]}
        disabled={disabled}
        onValueChange={(values) => onChange(values[0])}
        className="editor-slider"
      />
      {hint && <p className="slider-hint">{hint}</p>}
    </div>
  )
}
