import Autocomplete from '@mui/material/Autocomplete'
import TextField from '@mui/material/TextField'
import { useEffect, useState } from 'react'
import { searchPlaces } from '../api'
import type { Place } from '../types'

interface Props {
  label: string
  value: Place | null
  onChange: (place: Place | null) => void
}

export function PlaceField({ label, value, onChange }: Props) {
  const [text, setText] = useState(value?.label ?? '')
  const [found, setFound] = useState<{ query: string; places: Place[]; error?: string }>({ query: '', places: [] })
  const query = text.trim()
  const searching = query.length >= 3 && query !== value?.label && query !== found.query

  useEffect(() => {
    if (!searching) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchPlaces(query, controller.signal)
        .then((places) => setFound({ query, places }))
        .catch((error: Error) => {
          if (!controller.signal.aborted) setFound({ query, places: [], error: error.message })
        })
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, searching])

  return (
    <Autocomplete
      size="small"
      options={found.places}
      filterOptions={(options) => options}
      isOptionEqualToValue={(a, b) => a.lat === b.lat && a.lon === b.lon}
      value={value}
      inputValue={text}
      loading={searching}
      noOptionsText={
        query.length < 3 || query === value?.label ? 'Type a city or address' : (found.error ?? 'No place found')
      }
      onChange={(_, place) => onChange(place)}
      onInputChange={(_, next) => setText(next)}
      renderInput={(params) => <TextField {...params} label={label} required />}
    />
  )
}
