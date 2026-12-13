// All calendar maths happens in the browser's local time.
export function addDays(date: Date, days: number): Date {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return addDays(d, -((d.getDay() + 6) % 7))
}

/** YYYY-MM-DD of the local day. (toISOString would give the UTC day.) */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function timeKey(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function fromKeys(day: string, time: string): Date {
  return new Date(`${day}T${time}:00`)
}

/** Start and end of a span given as day + two times; an end before the start is the next day. */
export function span(day: string, from: string, to: string): { start: Date; end: Date } {
  const start = fromKeys(day, from)
  let end = fromKeys(day, to)
  if (end <= start) end = addDays(end, 1)
  return { start, end }
}

export function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7)
}
