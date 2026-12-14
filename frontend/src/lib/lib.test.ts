import { expect, test } from 'vitest'
import type { Checkpoint, Plan, RiskLevel, TruckRoute } from '../types'
import { toScale } from './heat'
import { explain } from './risk'
import { measureLine, mileAtTime, riskSegments } from './route'

const START = Date.parse('2026-01-10T00:00:00Z')

function route(risks: RiskLevel[], extra: Partial<TruckRoute> = {}): TruckRoute {
  return {
    miles_by_risk: { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 },
    average_risk: 0,
    checkpoints: risks.map((risk, i) => ({
      mile: i * 50,
      eta: new Date(START + i * 3_600_000).toISOString(),
      risk,
    })) as Checkpoint[],
    ...extra,
  } as TruckRoute
}

test('checkpoints with the same risk join into one stretch', () => {
  expect(riskSegments(route([0, 0, 3, 0]))).toEqual([
    { from: 0, to: 75, risk: 0 },
    { from: 75, to: 125, risk: 3 },
    { from: 125, to: 150, risk: 0 },
  ])
})

test('truck position follows the ETAs and stops at the destination', () => {
  const trip = route([0, 0, 0])
  expect(mileAtTime(trip, START + 1.5 * 3_600_000)).toBe(75)
  expect(mileAtTime(trip, START + 99 * 3_600_000)).toBe(100)
})

test('a mile is found on the line', () => {
  const line = measureLine(
    [
      [-100, 40],
      [-98, 40],
    ],
    200,
  )
  expect(line.pointAt(100)[0]).toBeCloseTo(-99)
  expect(line.progressAt(50)).toBeCloseTo(0.25)
})

test('colour scale steps up exactly at the thresholds', () => {
  expect(toScale(0, 'wind')).toBe(0)
  expect(toScale(25, 'wind')).toBe(1)
  expect(toScale(0.5, 'rain')).toBe(3)
  expect(toScale(90, 'wind')).toBe(4)
})

test('the reason names the rule that decided', () => {
  const miles = { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 }
  const plan = (routes: TruckRoute[], recommended: number | null) => ({ routes, recommended }) as Plan
  const calm = route([0])
  const severe = route([3], { miles_by_risk: { ...miles, severe: 40 } })
  const high = route([2], { miles_by_risk: { ...miles, high: 40 } })
  expect(explain(plan([severe, high], 1))).toContain('severe')
  expect(explain(plan([severe, high, calm], 2))).toContain('high-risk')
  expect(explain(plan([calm, route([0])], 0))).toContain('faster')
  expect(explain(plan([severe], null))).toContain('not allowed')
})
