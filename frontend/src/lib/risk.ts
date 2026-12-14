import type { Plan, RiskLevel, TruckRoute } from '../types'

export const RISK = [
  { name: 'Low', color: '#2f9e7a' },
  { name: 'Moderate', color: '#f2c230' },
  { name: 'High', color: '#ee7d22' },
  { name: 'Severe', color: '#cb2b2b' },
  { name: 'No travel', color: '#2b1b1f' },
] as const

export const riskColor = (level: RiskLevel) => RISK[level].color

/** One sentence that says which rule decided the recommendation. */
export function explain(plan: Plan): string {
  if (plan.recommended === null)
    return 'Every route has a stretch where travel is not allowed. Try another departure time.'
  const best = plan.routes[plan.recommended]
  const others = plan.routes.filter((route) => route !== best)
  if (others.length === 0) return 'Only one route was found for this trip.'

  // Same order as the API: the first rule that separates the routes is the reason.
  const rules: [(route: TruckRoute) => number, string][] = [
    [(r) => r.miles_by_risk.no_travel, 'It avoids the stretches where travel is not allowed.'],
    [(r) => r.miles_by_risk.severe, 'It has the fewest miles in severe weather.'],
    [(r) => r.miles_by_risk.high, 'It has the fewest miles in high-risk weather.'],
    [(r) => r.average_risk, 'It has the lowest average weather risk.'],
  ]
  let tied = others
  for (const [value, reason] of rules) {
    const stillTied = tied.filter((route) => value(route) === value(best))
    if (stillTied.length === 0) return reason
    tied = stillTied
  }
  return 'Weather risk is equal, so the faster route wins.'
}
