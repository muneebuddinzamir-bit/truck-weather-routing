import type { RiskLevel, TruckRoute } from '../types'

type LngLat = [number, number]

const rad = Math.PI / 180
const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) / rad

function miles([lon1, lat1]: LngLat, [lon2, lat2]: LngLat) {
  const h =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2
  return 2 * 3958.8 * Math.asin(Math.sqrt(h))
}

const flat = ([lon1, lat1]: LngLat, [lon2, lat2]: LngLat) => Math.hypot(lon2 - lon1, mercatorY(lat2) - mercatorY(lat1))

function runningTotal(line: LngLat[], measure: (a: LngLat, b: LngLat) => number) {
  const totals = [0]
  for (let i = 1; i < line.length; i++) totals.push(totals[i - 1] + measure(line[i - 1], line[i]))
  return totals
}

function interpolate(xs: number[], ys: number[], x: number) {
  if (x <= xs[0]) return ys[0]
  const i = xs.findIndex((value) => value >= x)
  if (i === -1) return ys[ys.length - 1]
  const span = xs[i] - xs[i - 1]
  return span === 0 ? ys[i] : ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / span
}

export interface Segment {
  from: number
  to: number
  risk: RiskLevel
}

/** Stretches of equal risk, in miles. Each checkpoint covers the road halfway to its neighbours, as in the API. */
export function riskSegments({ checkpoints }: TruckRoute): Segment[] {
  const segments: Segment[] = []
  checkpoints.forEach(({ mile, risk }, i) => {
    const from = i === 0 ? 0 : (checkpoints[i - 1].mile + mile) / 2
    const to = i === checkpoints.length - 1 ? mile : (mile + checkpoints[i + 1].mile) / 2
    const last = segments.at(-1)
    if (last?.risk === risk) last.to = to
    else segments.push({ from, to, risk })
  })
  return segments
}

/** Answers "where is mile X on this line?" for the map. */
export function measureLine(line: LngLat[], totalMiles: number) {
  const along = runningTotal(line, miles)
  const scale = along[along.length - 1] / totalMiles
  const onMap = runningTotal(line, flat)
  const lons = line.map((point) => point[0])
  const lats = line.map((point) => point[1])
  return {
    pointAt: (mile: number): LngLat => [interpolate(along, lons, mile * scale), interpolate(along, lats, mile * scale)],
    // MapLibre's line-progress is a share of the length on the flat map, not of the miles.
    progressAt: (mile: number) => interpolate(along, onMap, mile * scale) / onMap[onMap.length - 1],
  }
}

export function mileAtTime({ checkpoints }: TruckRoute, time: number) {
  return interpolate(
    checkpoints.map((c) => Date.parse(c.eta)),
    checkpoints.map((c) => c.mile),
    time,
  )
}
