import type { Place, Plan, TripInput } from './types'

const BASE = import.meta.env.VITE_API_URL ?? ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(BASE + path, init)
  } catch (error) {
    if (init?.signal?.aborted) throw error
    throw new Error('Could not reach the server. Check your connection and try again.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(firstMessage(body) ?? 'Something went wrong. Please try again.')
  return body as T
}

/** Django REST Framework nests messages by field. Show the first one. */
function firstMessage(body: unknown): string | null {
  if (typeof body === 'string') return body
  if (body === null || typeof body !== 'object') return null
  for (const value of Object.values(body)) {
    const message = firstMessage(value)
    if (message) return message
  }
  return null
}

export function searchPlaces(query: string, signal: AbortSignal) {
  return request<Place[]>(`/api/geocode?q=${encodeURIComponent(query)}`, { signal })
}

export function planTrip(trip: TripInput, signal: AbortSignal) {
  const point = ({ lat, lon }: Place) => ({ lat, lon })
  return request<Plan>('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: point(trip.origin),
      destination: point(trip.destination),
      departure: trip.departure.toISOString(),
      load_lb: trip.loadLb,
      interval_miles: trip.interval,
    }),
    signal,
  })
}
