const time = new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const zone = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })

export const formatTime = (value: string | Date) => time.format(new Date(value))

export const zoneName = () => zone.formatToParts(new Date()).find((part) => part.type === 'timeZoneName')?.value ?? ''

export const formatMiles = (miles: number) => `${Math.round(miles).toLocaleString('en-US')} mi`

export function formatDuration(seconds: number) {
  const minutes = Math.round(seconds / 60)
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} m`
}

/** Value for <input type="datetime-local">, in the browser's time zone. */
export function toInputValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function nextFullHour(hoursAhead = 1) {
  const date = new Date()
  date.setHours(date.getHours() + hoursAhead, 0, 0, 0)
  return date
}
