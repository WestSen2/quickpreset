import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { createHistogram } from '@/lib/image'
import type { HistogramData } from '@/lib/image'
import type { EditorSettings, LoadedImage, Preset } from '@/types/editor'

const BINS = 64
const EMPTY_HISTOGRAM: HistogramData = {
  red: Array(BINS).fill(0),
  green: Array(BINS).fill(0),
  blue: Array(BINS).fill(0),
}

interface HistogramProps {
  image: LoadedImage | null
  settings: EditorSettings
  presets: Preset[]
}

function channelPath(values: number[], maximum: number) {
  if (!maximum) return ''
  const width = 240
  const height = 92
  const points = values.map((value, index) => {
    const x = index / (BINS - 1) * width
    const y = height - Math.log1p(value) / Math.log1p(maximum) * (height - 5)
    return `${x.toFixed(2)},${y.toFixed(2)}`
  })
  return `M 0,${height} L ${points.join(' L ')} L ${width},${height} Z`
}

export function Histogram({ image, settings, presets }: HistogramProps) {
  const deferredSettings = useDeferredValue(settings)
  const [data, setData] = useState<HistogramData>(EMPTY_HISTOGRAM)

  useEffect(() => {
    let cancelled = false
    const frame = requestAnimationFrame(() => {
      const next = image ? createHistogram(image, deferredSettings, presets) : EMPTY_HISTOGRAM
      if (!cancelled) setData(next)
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [image, deferredSettings, presets])

  const paths = useMemo(() => {
    const maximum = Math.max(0, ...data.red, ...data.green, ...data.blue)
    return {
      red: channelPath(data.red, maximum),
      green: channelPath(data.green, maximum),
      blue: channelPath(data.blue, maximum),
    }
  }, [data])

  return (
    <div className="histogram-group">
      <div className="graph-heading"><h3>Histogram</h3><span>RGB</span></div>
      <svg className="histogram-graph" viewBox="0 0 240 100" role="img" aria-label="RGB histogram" preserveAspectRatio="none">
        <defs>
          <linearGradient id="histogram-base" x1="0" x2="1">
            <stop offset="0" stopColor="hsl(100 5% 12%)" />
            <stop offset="1" stopColor="hsl(100 5% 20%)" />
          </linearGradient>
        </defs>
        <rect width="240" height="92" fill="url(#histogram-base)" />
        {[1, 2, 3].map((line) => <line key={`vertical-${line}`} x1={line * 60} y1="0" x2={line * 60} y2="92" className="graph-grid-line" />)}
        {[1, 2].map((line) => <line key={`horizontal-${line}`} x1="0" y1={line * 30.67} x2="240" y2={line * 30.67} className="graph-grid-line" />)}
        <path d={paths.red} className="histogram-red" />
        <path d={paths.green} className="histogram-green" />
        <path d={paths.blue} className="histogram-blue" />
        {!image && <text x="120" y="51" textAnchor="middle" className="graph-empty-text">Open a photo to analyze tones</text>}
      </svg>
      <div className="histogram-labels"><span>Shadows</span><span>Midtones</span><span>Highlights</span></div>
    </div>
  )
}
