import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import InputAdornment from '@mui/material/InputAdornment'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useState, type FormEvent } from 'react'
import { nextFullHour, toInputValue, zoneName } from '../lib/format'
import type { Place, TripInput } from '../types'
import { PlaceField } from './PlaceField'

const EXAMPLE: [Place, Place] = [
  { label: 'Chicago, Illinois, US', lat: 41.87556, lon: -87.62442 },
  { label: 'Denver, Colorado, US', lat: 39.73924, lon: -104.98486 },
]

interface Props {
  loading: boolean
  onSubmit: (trip: TripInput) => void
}

export function TripForm({ loading, onSubmit }: Props) {
  const [origin, setOrigin] = useState<Place | null>(EXAMPLE[0])
  const [destination, setDestination] = useState<Place | null>(EXAMPLE[1])
  const [departure, setDeparture] = useState(() => toInputValue(nextFullHour()))
  const [load, setLoad] = useState('42000')
  const [interval, setInterval] = useState<TripInput['interval']>(25)
  const [limits] = useState(() => ({ min: toInputValue(new Date()), max: toInputValue(nextFullHour(10 * 24 - 1)) }))
  const [problem, setProblem] = useState<string | null>(null)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!origin || !destination) return setProblem('Choose both places from the list.')
    setProblem(null)
    onSubmit({ origin, destination, departure: new Date(departure), loadLb: Number(load), interval })
  }

  return (
    <Box component="form" onSubmit={submit}>
      <Stack spacing={1.75}>
        <PlaceField label="Origin" value={origin} onChange={setOrigin} />
        <PlaceField label="Destination" value={destination} onChange={setDestination} />
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.35fr 1fr' }, gap: 1.75 }}>
          <TextField
            size="small"
            type="datetime-local"
            label={`Departure (${zoneName()})`}
            value={departure}
            onChange={(event) => setDeparture(event.target.value)}
            required
            slotProps={{
              inputLabel: { shrink: true },
              htmlInput: limits,
            }}
          />
          <TextField
            size="small"
            type="number"
            label="Load weight"
            value={load}
            onChange={(event) => setLoad(event.target.value)}
            required
            slotProps={{
              htmlInput: { min: 0, max: 100000, step: 'any' },
              input: { endAdornment: <InputAdornment position="end">lb</InputAdornment> },
            }}
          />
        </Box>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography id="interval-label" variant="body2">
            Check weather every
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            color="primary"
            value={interval}
            aria-labelledby="interval-label"
            onChange={(_, next) => next && setInterval(next)}
          >
            {[10, 25, 50].map((miles) => (
              <ToggleButton key={miles} value={miles} sx={{ px: 1.5, py: 0.5 }}>
                {miles} mi
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Stack>
        {problem && <Alert severity="warning">{problem}</Alert>}
        <Button type="submit" variant="contained" size="large" loading={loading}>
          Compare routes
        </Button>
      </Stack>
    </Box>
  )
}
