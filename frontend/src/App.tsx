import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Skeleton from '@mui/material/Skeleton'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { lazy, Suspense, useRef, useState } from 'react'
import { planTrip } from './api'
import { CheckpointTable } from './components/CheckpointTable'
import { ForecastBar } from './components/ForecastBar'
import { RouteCard } from './components/RouteCard'
import { TripForm } from './components/TripForm'
import { explain } from './lib/risk'
import type { Metric, Plan, TripInput } from './types'

// The map library is large, so the form shows up before it has loaded.
const TripMap = lazy(() => import('./components/TripMap').then((module) => ({ default: module.TripMap })))

const NAMES = ['Route A', 'Route B', 'Route C']

export default function App() {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState(0)
  const [hour, setHour] = useState(0)
  const [metric, setMetric] = useState<Metric>('risk')
  const [showTable, setShowTable] = useState(false)
  const mapArea = useRef<HTMLDivElement>(null)
  const controller = useRef<AbortController | null>(null)

  async function compare(trip: TripInput) {
    controller.current?.abort()
    const { signal } = (controller.current = new AbortController())
    setLoading(true)
    setError(null)
    setPlan(null)
    try {
      const result = await planTrip(trip, signal)
      setSelected(result.recommended ?? 0)
      setHour(0)
      setPlan(result)
      mapArea.current?.scrollIntoView({ behavior: 'smooth' }) // on a phone the map is below the form
    } catch (problem) {
      if (!signal.aborted) setError((problem as Error).message)
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }

  return (
    <Box sx={{ display: 'grid', height: { md: '100dvh' }, gridTemplateColumns: { md: '412px 1fr' } }}>
      {/* On a phone the map sits between the form and the results. */}
      <Box
        component="main"
        sx={{ display: { xs: 'contents', md: 'block' }, p: { md: 2.5 }, overflowY: 'auto', minWidth: 0 }}
      >
        <Box sx={{ p: { xs: 2, md: 0 } }}>
          <Typography component="h1" variant="h1">
            Clearway
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 2.25 }}>
            Truck routes checked against the weather
          </Typography>
          <TripForm loading={loading} onSubmit={compare} />
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
        </Box>

        <Box
          aria-live="polite"
          sx={{ order: { xs: 2, md: 0 }, px: { xs: 2, md: 0 }, py: plan || loading ? { xs: 2, md: 3 } : 0 }}
        >
          {loading && (
            <Stack spacing={1.25} aria-label="Finding routes and weather">
              <Typography>Finding routes and the weather along them. This can take a few seconds.</Typography>
              {NAMES.map((name) => (
                <Skeleton key={name} variant="rounded" height={128} />
              ))}
            </Stack>
          )}
          {plan && (
            <Stack spacing={1.25}>
              <Box>
                <Typography component="h2" variant="h1">
                  {plan.recommended === null ? 'Do not leave at this time' : `Take ${NAMES[plan.recommended]}`}
                </Typography>
                <Typography>{explain(plan)}</Typography>
              </Box>
              {plan.routes.map((route, i) => (
                <RouteCard
                  key={NAMES[i]}
                  name={NAMES[i]}
                  route={route}
                  recommended={i === plan.recommended}
                  selected={i === selected}
                  onSelect={() => setSelected(i)}
                />
              ))}
              {plan.routes[0].profile === 'car' && (
                <Alert severity="info">
                  Truck routing is not available for this trip, so these are car routes. Check height and weight limits.
                </Alert>
              )}
              <Typography variant="body2" color="text.secondary">
                Driving time only. Rest breaks and live traffic are not included.
              </Typography>
              <Button variant="outlined" aria-expanded={showTable} onClick={() => setShowTable(!showTable)}>
                {showTable ? 'Hide checkpoints' : `Show all checkpoints for ${NAMES[selected]}`}
              </Button>
              {showTable && <CheckpointTable route={plan.routes[selected]} />}
            </Stack>
          )}
        </Box>
      </Box>

      <Box ref={mapArea} sx={{ position: 'relative', height: { xs: '78dvh', md: '100%' }, order: { xs: 1, md: 0 } }}>
        <Suspense fallback={null}>
          <TripMap plan={plan} selected={selected} hour={hour} metric={metric} onSelect={setSelected} />
        </Suspense>
        {plan && (
          <ForecastBar times={plan.heatmap.times} hour={hour} metric={metric} onHour={setHour} onMetric={setMetric} />
        )}
      </Box>
    </Box>
  )
}
