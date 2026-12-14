import Box from '@mui/material/Box'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import { formatTime } from '../lib/format'
import { RISK, riskColor } from '../lib/risk'
import type { TruckRoute } from '../types'

export function CheckpointTable({ route }: { route: TruckRoute }) {
  return (
    <TableContainer sx={{ bgcolor: 'background.paper', borderRadius: 1, border: 1, borderColor: 'divider' }}>
      <Table size="small" aria-label="Checkpoints" sx={{ '& td, & th': { px: 1, whiteSpace: 'nowrap' } }}>
        <TableHead>
          <TableRow>
            <TableCell align="right">Mile</TableCell>
            <TableCell>ETA</TableCell>
            <TableCell align="right">Wind mph</TableCell>
            <TableCell align="right">Rain in/h</TableCell>
            <TableCell align="right">Snow in/h</TableCell>
            <TableCell>Risk</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {route.checkpoints.map((c) => (
            <TableRow key={c.mile}>
              <TableCell align="right">{Math.round(c.mile)}</TableCell>
              <TableCell>{formatTime(c.eta)}</TableCell>
              <TableCell align="right">{Math.round(c.wind_mph)}</TableCell>
              <TableCell align="right">{c.rain_in.toFixed(2)}</TableCell>
              <TableCell align="right">{c.snow_in.toFixed(2)}</TableCell>
              <TableCell>
                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: riskColor(c.risk) }} />
                  {RISK[c.risk].name}
                </Box>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
