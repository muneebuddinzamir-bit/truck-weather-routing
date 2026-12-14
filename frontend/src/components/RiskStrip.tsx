import Box from '@mui/material/Box'
import { RISK, riskColor } from '../lib/risk'
import { riskSegments } from '../lib/route'
import type { TruckRoute } from '../types'

/** The road from start to end as one bar, coloured by the risk at each stretch. */
export function RiskStrip({ route }: { route: TruckRoute }) {
  const segments = riskSegments(route)
  const summary = segments.map((s) => `${RISK[s.risk].name} from mile ${Math.round(s.from)} to ${Math.round(s.to)}`)
  return (
    <Box
      role="img"
      aria-label={`Risk along the route: ${summary.join(', ')}`}
      sx={{ display: 'flex', height: 10, borderRadius: 0.5, overflow: 'hidden' }}
    >
      {segments.map((segment) => (
        <Box
          key={segment.from}
          sx={{ flexGrow: segment.to - segment.from, flexBasis: 0, bgcolor: riskColor(segment.risk) }}
        />
      ))}
    </Box>
  )
}
