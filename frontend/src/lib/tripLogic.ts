export interface TripPoint { name: string; lat: number; lng: number; kind: 'change' | 'dest' }
export interface TripState { points: TripPoint[]; idx: number; approached: boolean }
export interface TripEvent { type: 'approach' | 'arrive' | 'done'; point: TripPoint; dist: number }
export interface Pos { lat: number; lng: number; accuracy?: number }

export function distM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000, rad = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
/** One GPS fix in, new state and events out. Poor fixes (accuracy worse than 300 m) are ignored so a bad reading never rings the bell. */
export function stepTrip(s: TripState, pos: Pos, radius: number): { state: TripState; events: TripEvent[]; dist: number | null } {
  const target = s.points[s.idx]
  if (!target || (pos.accuracy !== undefined && pos.accuracy > 300)) return { state: s, events: [], dist: null }
  const d = distM(pos, target), events: TripEvent[] = []
  if (d <= radius) {
    events.push({ type: 'arrive', point: target, dist: d })
    if (s.idx === s.points.length - 1) events.push({ type: 'done', point: target, dist: d })
    return { state: { ...s, idx: s.idx + 1, approached: false }, events, dist: d }
  }
  if (!s.approached && d <= radius * 2.5) {
    events.push({ type: 'approach', point: target, dist: d })
    return { state: { ...s, approached: true }, events, dist: d }
  }
  return { state: s, events, dist: d }
}
export const fmtDist = (m: number) => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`)

export interface Reminder { id: string; routeId: number; routeCode: string; stopId: number; stopName: string; at: number; lead: number }
/** Which reminders should ring now, and which are stale (the bus time passed more than 10 minutes ago). */
export function sortReminders(list: Reminder[], now: number): { fire: Reminder[]; keep: Reminder[] } {
  const fire: Reminder[] = [], keep: Reminder[] = []
  for (const r of list) {
    if (now > r.at + 10 * 60_000) continue
    if (now >= r.at - r.lead * 60_000) fire.push(r); else keep.push(r)
  }
  return { fire, keep }
}
