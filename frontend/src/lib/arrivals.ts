// Arrival estimation engine. Karachi is UTC+5 with no DST, so local time = UTC + 5h.
export type Source = 'live-gps' | 'timetable' | 'frequency' | 'unavailable'
export interface Service { // one route+direction, times "HH:MM" in Asia/Karachi
  days: number[]            // 0=Sun..6=Sat
  first: string; last: string
  headwayMin?: number       // frequency-based
  departures?: string[]     // explicit timetable (preferred when present)
  stopOffsetMin: number     // minutes from origin departure to this stop
}
export interface Arrival { at: Date; minutes: number; source: Source; label: string }
const KHI = 5 * 3600_000, DAY = 86400_000
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }

export function nextArrivals(s: Service | undefined, now = new Date(), count = 3): Arrival[] {
  const none = (label: string): Arrival[] => [{ at: now, minutes: NaN, source: 'unavailable', label }]
  if (!s || (!s.departures?.length && !s.headwayMin)) return none('Arrival estimate unavailable')
  const out: Arrival[] = []
  const today = Math.floor((now.getTime() + KHI) / DAY) * DAY // Karachi midnight (shifted)
  for (let d = -1; d <= 2 && out.length < count; d++) { // -1: trips past midnight from yesterday
    const dayStart = today + d * DAY
    if (!s.days.includes(new Date(dayStart).getUTCDay())) continue
    const deps = s.departures?.length ? s.departures.map(toMin)
      : Array.from({ length: Math.floor((toMin(s.last) - toMin(s.first)) / s.headwayMin!) + 1 }, (_, i) => toMin(s.first) + i * s.headwayMin!)
    for (const dep of deps) {
      const arrMs = dayStart + (dep + s.stopOffsetMin) * 60_000 - KHI
      if (arrMs < now.getTime() || out.length >= count) continue
      const minutes = Math.ceil((arrMs - now.getTime()) / 60_000)
      const source: Source = s.departures?.length ? 'timetable' : 'frequency'
      out.push({ at: new Date(arrMs), minutes, source, label: `Expected in ${minutes} min — ${source} estimate` })
    }
  }
  return out.length ? out : none('No more scheduled buses')
}
// Schedule alone never confirms arrival.
export const afterScheduled = (mins: number) => `Scheduled arrival was ${mins} min ago — actual arrival not confirmed`
