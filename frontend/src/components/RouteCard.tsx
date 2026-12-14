import ButtonBase from '@mui/material/ButtonBase'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { formatDuration, formatMiles, formatTime } from '../lib/format'
import { RISK, riskColor } from '../lib/risk'
import type { RiskLevel, TruckRoute } from '../types'
import { RiskStrip } from './RiskStrip'

interface Props {
  name: string
  route: TruckRoute
  recommended: boolean
  selected: boolean
  onSelect: () => void
}

const LEVELS = ['low', 'moderate', 'high', 'severe', 'no_travel'] as const

export function RouteCard({ name, route, recommended, selected, onSelect }: Props) {
  return (
    <ButtonBase
      onClick={onSelect}
      aria-pressed={selected}
      sx={{
        display: 'block',
        width: '100%',
        p: 1.75,
        textAlign: 'left',
        borderRadius: 1,
        border: '2px solid',
        borderColor: selected ? 'primary.main' : 'divider',
        bgcolor: 'background.paper',
        '&:hover': { borderColor: selected ? 'primary.main' : 'text.secondary' },
        '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'primary.light', outlineOffset: 2 },
      }}
    >
      <Stack spacing={1.1}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Typography component="h3" sx={{ fontWeight: 700 }}>
            {name}
            {recommended && (
              <Typography component="span" variant="body2" sx={{ ml: 1, fontWeight: 700, color: '#1c7456' }}>
                Recommended
              </Typography>
            )}
            {!route.can_travel && (
              <Typography component="span" variant="body2" sx={{ ml: 1, fontWeight: 700, color: 'error.main' }}>
                Do not travel
              </Typography>
            )}
          </Typography>
          <Typography sx={{ fontWeight: 700 }}>{formatDuration(route.duration_seconds)}</Typography>
        </Stack>
        <RiskStrip route={route} />
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 1.75, rowGap: 0.25 }}>
          {LEVELS.map(
            (level, i) =>
              route.miles_by_risk[level] > 0 && (
                <Typography key={level} variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: riskColor(i as RiskLevel) }} />
                  {RISK[i].name} {formatMiles(route.miles_by_risk[level])}
                </Typography>
              ),
          )}
        </Stack>
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', columnGap: 1.5, justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">
            {formatMiles(route.distance_miles)}, average risk {route.average_risk.toFixed(2)} of 4
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Arrives {formatTime(route.arrival)}
          </Typography>
        </Stack>
      </Stack>
    </ButtonBase>
  )
}
