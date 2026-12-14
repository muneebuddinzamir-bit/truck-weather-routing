export type RiskLevel = 0 | 1 | 2 | 3 | 4
export type Metric = 'risk' | 'wind' | 'rain' | 'snow'

export interface Place {
  label: string
  lat: number
  lon: number
}

export interface Checkpoint {
  lat: number
  lon: number
  mile: number
  eta: string
  wind_mph: number
  gust_mph: number
  rain_in: number
  snow_in: number
  risk: RiskLevel
  cause: 'wind' | 'rain' | 'snow' | null
}

export interface TruckRoute {
  profile: 'truck' | 'car'
  distance_miles: number
  duration_seconds: number
  arrival: string
  can_travel: boolean
  average_risk: number
  miles_by_risk: Record<'low' | 'moderate' | 'high' | 'severe' | 'no_travel', number>
  line: [number, number][]
  checkpoints: Checkpoint[]
}

export interface HeatCell extends Record<Metric, number[]> {
  lat: number
  lon: number
}

export interface Heatmap {
  cell_miles: number
  times: string[]
  cells: HeatCell[]
}

export interface Plan {
  recommended: number | null
  routes: TruckRoute[]
  heatmap: Heatmap
}

export interface TripInput {
  origin: Place
  destination: Place
  departure: Date
  loadLb: number
  interval: 10 | 25 | 50
}
