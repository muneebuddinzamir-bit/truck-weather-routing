import type { HeatCell, Heatmap, Metric } from '../types'
import { RISK } from './risk'

/** Where each metric crosses into Moderate, High, Severe and No travel. Used only for colour; risk comes from the API. */
export const THRESHOLDS: Record<Metric, number[]> = {
  risk: [0.5, 1.5, 2.5, 3.5],
  wind: [25, 35, 45, 55],
  rain: [0.1, 0.25, 0.5, 1],
  snow: [0.5, 1, 2, 3],
}

type Rgb = [number, number, number]
const hexToRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb

const CALM: Rgb = [196, 226, 216]
const STOPS: Rgb[] = [CALM, ...RISK.map((level) => hexToRgb(level.color))]

/** 0 is calm, 1 the start of Moderate, 4 the start of No travel. The same colours then work for every metric. */
export function toScale(value: number, metric: Metric) {
  const limits = THRESHOLDS[metric]
  const i = limits.findIndex((limit) => value < limit)
  if (i === -1) return 4
  const low = i === 0 ? 0 : limits[i - 1]
  return i + (value - low) / (limits[i] - low)
}

export function scaleColor(scale: number): Rgb {
  // The pure colour of a level sits in its middle. Below Moderate it deepens as the limit gets close.
  const position = scale < 1 ? scale * 1.5 : Math.min(scale + 0.5, STOPS.length - 1)
  const i = Math.min(Math.floor(position), STOPS.length - 2)
  const share = position - i
  return STOPS[i].map((channel, k) => Math.round(channel + (STOPS[i + 1][k] - channel) * share)) as Rgb
}

const rad = Math.PI / 180
const toY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2))
const toLat = (y: number) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / rad

const WIDTH = 220
const REACH = 1.9 // a cell colours the map up to this many cell widths away

/**
 * Draws the corridor weather on a small canvas that MapLibre stretches over the map.
 * Which cells colour which pixel never changes, so it is worked out once. Moving the slider
 * only mixes new numbers, which takes about a millisecond.
 */
export class HeatRenderer {
  readonly canvas = document.createElement('canvas')
  readonly corners: [[number, number], [number, number], [number, number], [number, number]]
  private readonly cells: HeatCell[]
  private readonly pixels: { index: number; cells: Uint16Array; weights: Float32Array; alpha: number }[] = []
  private readonly context: CanvasRenderingContext2D
  private readonly image: ImageData

  constructor({ cells, cell_miles }: Heatmap) {
    this.cells = cells
    const latStep = cell_miles / 69
    const lonStep = latStep / Math.cos((cells.reduce((sum, c) => sum + c.lat, 0) / cells.length) * rad)
    const lons = cells.map((c) => c.lon)
    const lats = cells.map((c) => c.lat)
    const west = Math.min(...lons) - lonStep * REACH
    const east = Math.max(...lons) + lonStep * REACH
    const top = toY(Math.max(...lats) + latStep * REACH)
    const bottom = toY(Math.min(...lats) - latStep * REACH)
    const ratio = (top - bottom) / ((east - west) * rad)
    const width = ratio > 1 ? Math.max(40, Math.round(WIDTH / ratio)) : WIDTH
    const height = Math.max(40, Math.round(width * ratio))

    this.corners = [
      [west, toLat(top)],
      [east, toLat(top)],
      [east, toLat(bottom)],
      [west, toLat(bottom)],
    ]
    this.canvas.width = width
    this.canvas.height = height
    this.context = this.canvas.getContext('2d')!
    this.image = this.context.createImageData(width, height)

    for (let row = 0; row < height; row++) {
      const lat = toLat(top - ((row + 0.5) / height) * (top - bottom))
      for (let column = 0; column < width; column++) {
        const lon = west + ((column + 0.5) / width) * (east - west)
        const near: number[] = []
        const weights: number[] = []
        let sum = 0
        cells.forEach((cell, i) => {
          const distance = Math.hypot((cell.lat - lat) / latStep, (cell.lon - lon) / lonStep)
          if (distance >= REACH) return
          const weight = (1 - (distance / REACH) ** 2) ** 2
          near.push(i)
          weights.push(weight)
          sum += weight
        })
        if (sum < 0.15) continue
        this.pixels.push({
          index: (row * width + column) * 4,
          cells: Uint16Array.from(near),
          weights: Float32Array.from(weights, (w) => w / sum),
          alpha: Math.min(1, (sum - 0.15) / 1.6) * 200, // fades out at the edge of the corridor
        })
      }
    }
  }

  draw(metric: Metric, hour: number) {
    const before = Math.floor(hour)
    const after = Math.min(before + 1, this.cells[0][metric].length - 1)
    const share = hour - before
    const values = this.cells.map((cell) => cell[metric][before] * (1 - share) + cell[metric][after] * share)
    const { data } = this.image
    for (const pixel of this.pixels) {
      let value = 0
      for (let i = 0; i < pixel.cells.length; i++) value += values[pixel.cells[i]] * pixel.weights[i]
      const [r, g, b] = scaleColor(toScale(value, metric))
      data[pixel.index] = r
      data[pixel.index + 1] = g
      data[pixel.index + 2] = b
      data[pixel.index + 3] = pixel.alpha
    }
    this.context.putImageData(this.image, 0, 0)
  }
}
