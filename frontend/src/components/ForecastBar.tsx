import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Slider from '@mui/material/Slider'
import Stack from '@mui/material/Stack'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import Typography from '@mui/material/Typography'
import { useEffect, useState } from 'react'
import { formatTime } from '../lib/format'
import { RISK } from '../lib/risk'
import type { Metric } from '../types'

const LIMITS: Record<Metric, string[]> = {
  risk: RISK.map((level) => level.name),
  wind: ['<25 mph', '25', '35', '45', '55+'],
  rain: ['<0.10 in/h', '0.10', '0.25', '0.50', '>1.00'],
  snow: ['<0.5 in/h', '0.5', '1.0', '2.0', '>3.0'],
}

interface Props {
  times: string[]
  hour: number
  metric: Metric
  onHour: (hour: number) => void
  onMetric: (metric: Metric) => void
}

export function ForecastBar({ times, hour, metric, onHour, onMetric }: Props) {
  const [playing, setPlaying] = useState(false)
  const last = times.length - 1

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => (hour >= last ? setPlaying(false) : onHour(hour + 1)), 320)
    return () => clearTimeout(timer)
  }, [playing, hour, last, onHour])

  function togglePlay() {
    if (!playing && hour >= last) onHour(0)
    setPlaying(!playing)
  }

  return (
    <Paper
      elevation={3}
      sx={{
        position: 'absolute',
        zIndex: 2,
        left: 12,
        right: 12,
        bottom: 32,
        mx: 'auto',
        maxWidth: 760,
        px: 2,
        pt: 1.25,
        pb: 1,
      }}
    >
      <Stack
        direction="row"
        useFlexGap
        sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Typography component="h2" variant="h2" aria-live={playing ? 'off' : 'polite'}>
          {formatTime(times[hour])}
          <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
            {hour === 0 ? 'at departure' : `${hour} h after departure`}
          </Typography>
        </Typography>
        <ToggleButtonGroup
          exclusive
          size="small"
          color="primary"
          value={metric}
          aria-label="Heatmap shows"
          onChange={(_, next) => next && onMetric(next)}
        >
          {(['risk', 'wind', 'rain', 'snow'] as const).map((name) => (
            <ToggleButton key={name} value={name} sx={{ px: 1.25, py: 0.25, textTransform: 'capitalize' }}>
              {name}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <IconButton onClick={togglePlay} aria-label={playing ? 'Pause forecast' : 'Play forecast'} edge="start">
          {playing ? <PauseIcon /> : <PlayArrowIcon />}
        </IconButton>
        <Slider
          value={hour}
          min={0}
          max={last}
          step={1}
          marks={[0, 12, 24, 36, 48].map((value) => ({ value, label: `${value} h` }))}
          aria-label="Forecast hour"
          sx={{ '& .MuiSlider-markLabel': { fontSize: 12 } }}
          getAriaValueText={(value) => formatTime(times[value])}
          onChange={(_, next) => {
            setPlaying(false)
            onHour(next as number)
          }}
        />
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '2px', mt: 1.5 }}>
        {RISK.map((level, i) => (
          <Box key={level.name}>
            <Box sx={{ height: 6, bgcolor: level.color }} />
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{LIMITS[metric][i]}</Typography>
          </Box>
        ))}
      </Box>
    </Paper>
  )
}
