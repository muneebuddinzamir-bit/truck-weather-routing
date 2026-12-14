import Box from '@mui/material/Box'
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  type CanvasSource,
  type ExpressionSpecification,
  setWorkerUrl,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatTime } from '../lib/format'
import { HeatRenderer } from '../lib/heat'
import { RISK, riskColor } from '../lib/risk'
import { measureLine, mileAtTime, riskSegments } from '../lib/route'
import type { Checkpoint, Metric, Plan, TruckRoute } from '../types'

setWorkerUrl(workerUrl) // Vite gives the worker file its own address

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const CENTER: [number, number] = [-97, 39.5]

interface Props {
  plan: Plan | null
  selected: number
  hour: number
  metric: Metric
  onSelect: (index: number) => void
}

export function TripMap({ plan, selected, hour, metric, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const heat = useMemo(() => (plan ? new HeatRenderer(plan.heatmap) : null), [plan])
  const route = plan?.routes[selected] ?? null

  useEffect(() => {
    const instance = new MapLibreMap({
      container: container.current!,
      style: STYLE,
      center: CENTER,
      zoom: 3.4,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
    })
    instance.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: 'Weather by <a href="https://open-meteo.com/">Open-Meteo</a>',
      }),
      'top-left',
    )
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    instance.once('load', () => setMap(instance))
    return () => {
      setMap(null)
      instance.remove()
    }
  }, [])

  // One set of layers per plan. Runs again only when a new trip is planned.
  useEffect(() => {
    if (!map || !plan || !heat) return
    const firstLabel = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
    map.addSource('heat', { type: 'canvas', canvas: heat.canvas, coordinates: heat.corners, animate: false })
    map.addLayer({ id: 'heat', type: 'raster', source: 'heat', paint: { 'raster-fade-duration': 0 } }, firstLabel)

    const bounds = new LngLatBounds()
    plan.routes.forEach((item, i) => {
      item.line.forEach((point) => bounds.extend(point))
      map.addSource(`route-${i}`, {
        type: 'geojson',
        lineMetrics: true,
        data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: item.line } },
      })
      const layout = { 'line-cap': 'round', 'line-join': 'round' } as const
      map.addLayer({
        id: `casing-${i}`,
        type: 'line',
        source: `route-${i}`,
        layout,
        paint: { 'line-color': '#fff', 'line-width': 7 },
      })
      map.addLayer({
        id: `line-${i}`,
        type: 'line',
        source: `route-${i}`,
        layout,
        paint: { 'line-color': '#7d8b95', 'line-width': 4 },
      })
      map.addLayer({
        id: `risk-${i}`,
        type: 'line',
        source: `route-${i}`,
        layout: { ...layout, visibility: 'none' },
        paint: { 'line-width': 6, 'line-gradient': riskGradient(item) },
      })
      map.on('click', `line-${i}`, () => onSelect(i))
      map.on('mouseenter', `line-${i}`, () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', `line-${i}`, () => (map.getCanvas().style.cursor = ''))
    })

    const ends = [plan.routes[0].line[0], plan.routes[0].line.at(-1)!].map((point, i) =>
      new Marker({ element: endMarker(i === 0 ? 'Start' : 'End'), anchor: 'bottom', offset: [0, -20] })
        .setLngLat(point)
        .addTo(map),
    )
    const phone = map.getContainer().clientWidth < 600
    map.fitBounds(bounds, {
      padding: phone ? { top: 50, bottom: 185, left: 24, right: 24 } : { top: 70, bottom: 200, left: 60, right: 70 },
      duration: 600,
    })

    return () => {
      if (!map.style) return // the map itself is already gone
      ends.forEach((marker) => marker.remove())
      plan.routes.forEach((_, i) => {
        map.removeLayer(`risk-${i}`)
        map.removeLayer(`line-${i}`)
        map.removeLayer(`casing-${i}`)
        map.removeSource(`route-${i}`)
      })
      map.removeLayer('heat')
      map.removeSource('heat')
    }
  }, [map, plan, heat, onSelect])

  // The selected route is thick, coloured by risk and on top. The others are grey.
  useEffect(() => {
    if (!map || !plan || !route) return
    plan.routes.forEach((_, i) => {
      const active = i === selected
      map.setLayoutProperty(`risk-${i}`, 'visibility', active ? 'visible' : 'none')
      map.setPaintProperty(`casing-${i}`, 'line-width', active ? 11 : 7)
      map.setPaintProperty(`casing-${i}`, 'line-color', active ? '#12212c' : '#fff')
    })
    for (const layer of ['casing', 'line', 'risk']) map.moveLayer(`${layer}-${selected}`)

    const popup = new Popup({ offset: 12, maxWidth: '260px' })
    const size = map.getContainer().clientWidth < 600 ? '10px' : '14px'
    const markers = route.checkpoints.map((checkpoint) => {
      const element = document.createElement('button')
      element.type = 'button'
      element.setAttribute('aria-label', `Mile ${Math.round(checkpoint.mile)}, ${RISK[checkpoint.risk].name} risk`)
      Object.assign(element.style, {
        width: size,
        height: size,
        padding: '0',
        borderRadius: '50%',
        border: '2px solid #fff',
        outline: '1.5px solid #12212c',
        background: riskColor(checkpoint.risk),
        cursor: 'pointer',
      })
      element.addEventListener('click', (event) => {
        event.stopPropagation()
        popup.setLngLat([checkpoint.lon, checkpoint.lat]).setDOMContent(checkpointDetails(checkpoint)).addTo(map)
      })
      return new Marker({ element }).setLngLat([checkpoint.lon, checkpoint.lat]).addTo(map)
    })
    return () => {
      popup.remove()
      markers.forEach((marker) => marker.remove())
    }
  }, [map, plan, route, selected])

  // Heatmap: glide to the new hour instead of jumping.
  const drawnHour = useRef(0)
  useEffect(() => {
    if (!map || !heat) return
    const source = map.getSource<CanvasSource>('heat')
    if (!source) return
    const from = drawnHour.current
    const started = performance.now()
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const step = (now: number) => {
      const share = still ? 1 : Math.min(1, Math.max(0, now - started) / 220)
      drawnHour.current = from + (hour - from) * share
      heat.draw(metric, drawnHour.current)
      // A still canvas source uploads its picture only on play().
      source.play()
      source.pause()
      map.triggerRepaint()
      if (share < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [map, heat, hour, metric])

  // The truck moves along the selected route with the slider.
  const truck = useRef<Marker | null>(null)
  const measured = useMemo(() => (route ? measureLine(route.line, route.distance_miles) : null), [route])
  useEffect(() => {
    if (!map || !plan || !route || !measured) return
    const position = measured.pointAt(mileAtTime(route, Date.parse(plan.heatmap.times[hour])))
    truck.current ??= new Marker({ element: truckMarker() })
    truck.current.setLngLat(position).addTo(map)
  }, [map, plan, route, measured, hour])
  useEffect(
    () => () => {
      truck.current?.remove()
      truck.current = null
    },
    [map, plan],
  )

  return <Box ref={container} role="region" aria-label="Route map" sx={{ position: 'absolute', inset: 0 }} />
}

const solid = (color: string): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['line-progress'],
  0,
  color,
  1,
  color,
]

function riskGradient(route: TruckRoute): ExpressionSpecification {
  const [first, ...rest] = riskSegments(route)
  if (rest.length === 0) return solid(riskColor(first.risk))
  const { progressAt } = measureLine(route.line, route.distance_miles)
  return [
    'step',
    ['line-progress'],
    riskColor(first.risk),
    ...rest.flatMap((segment) => [progressAt(segment.from), riskColor(segment.risk)]),
  ] as ExpressionSpecification
}

function endMarker(text: string) {
  const element = document.createElement('div')
  element.textContent = text
  element.style.cssText =
    'background:#12324a;color:#fff;font-weight:700;font-size:13px;line-height:1;padding:6px 8px 4px;border-radius:5px;pointer-events:none;z-index:1'
  return element
}

function truckMarker() {
  const element = document.createElement('div')
  element.setAttribute('aria-hidden', 'true')
  element.style.cssText =
    'width:34px;height:34px;border-radius:50%;background:#12324a;border:3px solid #fff;display:grid;place-items:center;pointer-events:none;z-index:1'
  element.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M20 8h-3V4H3a2 2 0 0 0-2 2v11h2a3 3 0 0 0 6 0h6a3 3 0 0 0 6 0h2v-5zM6 18.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3m13.500-9 1.960 2.500H17V9.500zM18 18.500a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3"/></svg>'
  return element
}

function checkpointDetails(c: Checkpoint) {
  const box = document.createElement('div')
  const cause = c.cause ? ` (${c.cause})` : ''
  const lines = [
    `Mile ${Math.round(c.mile)}, ${formatTime(c.eta)}`,
    `${RISK[c.risk].name} risk${cause}`,
    `Wind ${Math.round(c.wind_mph)} mph, gusts ${Math.round(c.gust_mph)} mph`,
    `Rain ${c.rain_in.toFixed(2)} in/h, snow ${c.snow_in.toFixed(2)} in/h`,
  ]
  lines.forEach((text, i) => {
    const line = document.createElement('div')
    line.textContent = text
    line.style.cssText = `font-size:14px;line-height:1.5;font-weight:${i < 2 ? 700 : 400}`
    box.append(line)
  })
  return box
}
