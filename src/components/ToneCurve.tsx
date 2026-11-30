import { useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { DEFAULT_CURVE } from '@/lib/presets'

const WIDTH = 240
const HEIGHT = 160
const PADDING = 14
const POINT_NAMES = ['Black point', 'Shadows', 'Midtones', 'Highlights', 'White point']
const clamp = (value: number) => Math.min(255, Math.max(0, value))
const isLinear = (curve: number[]) => curve.every((value, index) => Math.abs(value - DEFAULT_CURVE[index]) < 0.001)

interface ToneCurveProps {
  value: number[]
  disabled?: boolean
  onChange: (curve: number[]) => void
}

export function ToneCurve({ value, disabled = false, onChange }: ToneCurveProps) {
  const [dragging, setDragging] = useState<number | null>(null)
  const xFor = (index: number) => PADDING + index / 4 * (WIDTH - PADDING * 2)
  const yFor = (output: number) => HEIGHT - PADDING - output / 255 * (HEIGHT - PADDING * 2)
  const path = value.map((output, index) => `${index === 0 ? 'M' : 'L'} ${xFor(index)},${yFor(output)}`).join(' ')

  const updatePoint = (index: number, output: number) => {
    onChange(value.map((current, point) => point === index ? Math.round(clamp(output)) : current))
  }

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (dragging === null || disabled) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const localY = (event.clientY - bounds.top) / bounds.height * HEIGHT
    const output = (HEIGHT - PADDING - localY) / (HEIGHT - PADDING * 2) * 255
    updatePoint(dragging, output)
  }

  const onPointKeyDown = (event: KeyboardEvent<SVGCircleElement>, index: number) => {
    if (disabled) return
    let next = value[index]
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') next += event.shiftKey ? 16 : 4
    else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') next -= event.shiftKey ? 16 : 4
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = 255
    else return
    event.preventDefault()
    updatePoint(index, next)
  }

  return (
    <div className="tone-curve-group">
      <div className="graph-heading">
        <h3>Tone curve</h3>
        <button className="graph-reset" aria-label="Reset tone curve" title="Reset tone curve" disabled={disabled || isLinear(value)} onClick={() => onChange([...DEFAULT_CURVE])}><RotateCcw size={12} />Reset</button>
      </div>
      <svg
        className={`tone-curve-graph ${disabled ? 'disabled' : ''}`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="group"
        aria-label="Tone curve editor"
        onPointerMove={onPointerMove}
        onPointerUp={() => setDragging(null)}
        onPointerCancel={() => setDragging(null)}
      >
        <rect x={PADDING} y={PADDING} width={WIDTH - PADDING * 2} height={HEIGHT - PADDING * 2} className="curve-background" />
        {[1, 2, 3].map((line) => <line key={`curve-v-${line}`} x1={xFor(line)} y1={PADDING} x2={xFor(line)} y2={HEIGHT - PADDING} className="graph-grid-line" />)}
        {[1, 2, 3].map((line) => <line key={`curve-h-${line}`} x1={PADDING} y1={yFor(line * 64)} x2={WIDTH - PADDING} y2={yFor(line * 64)} className="graph-grid-line" />)}
        <line x1={PADDING} y1={HEIGHT - PADDING} x2={WIDTH - PADDING} y2={PADDING} className="curve-baseline" />
        <path d={path} className="tone-curve-line" />
        {value.map((output, index) => (
          <circle
            key={POINT_NAMES[index]}
            cx={xFor(index)}
            cy={yFor(output)}
            r="6"
            className={`curve-point ${dragging === index ? 'dragging' : ''}`}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={`${POINT_NAMES[index]} tone curve point`}
            aria-valuemin={0}
            aria-valuemax={255}
            aria-valuenow={Math.round(output)}
            aria-disabled={disabled}
            onPointerDown={(event) => {
              if (disabled) return
              event.currentTarget.setPointerCapture(event.pointerId)
              setDragging(index)
            }}
            onPointerUp={() => setDragging(null)}
            onKeyDown={(event) => onPointKeyDown(event, index)}
          />
        ))}
      </svg>
      <div className="curve-labels"><span>Input tones</span><span>Drag points or use arrow keys</span></div>
    </div>
  )
}
