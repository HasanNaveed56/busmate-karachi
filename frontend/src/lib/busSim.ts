// Bus position + arrival engine. Real GPS does not exist yet, so buses are placed from the timetable.
// The same clock drives the map, the bus card and the stop board, so "reaches in 3 min" always agrees everywhere.
//
// Model (per route, per direction):
//   • a bus leaves the terminal every `headway` min between first and last departure (the return direction runs half a headway later)
//   • the time it reaches each stop is the route's own arrival_offset_minutes (or distance ÷ 18 km/h when offsets are missing)
//   • at each stop it waits DWELL min, then glides to the next stop (ease in / out) along the drawn stop-to-stop line
import type { MapPoint, MapRoute } from './api'

export const DWELL = 0.4          // minutes a bus stands at a stop
export const SPEED_KMH = 18
const KHI = 5 * 3600_000, MIN = 60_000, DAY = 1440
export type Dir = 'out' | 'in'
export interface Path { dir: Dir; stops: MapPoint[]; t: number[]; total: number; toward: string }
export interface Plan { route: MapRoute; first: number; last: number; headway: number; paths: Record<Dir, Path> }

const toMin = (s: string | null | undefined) => { if (!s) return null; const [h, m] = s.split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null }
const hav = (a: MapPoint, b: MapPoint) => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dg = (b.lng - a.lng) * r
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)) }

/** Minutes from departure to each stop (non-decreasing). */
export function stopTimes(pts: MapPoint[]): number[] {
  const off = pts.map(p => p.offset_min)
  if (off.every(o => typeof o === 'number') && (off as number[]).every((o, i) => i === 0 || o >= (off as number[])[i - 1]) && (off as number[])[off.length - 1] > 0) return (off as number[]).map(o => o - (off as number[])[0])
  const t = [0]
  for (let i = 1; i < pts.length; i++) {
    const d = typeof pts[i].distance_km === 'number' && typeof pts[i - 1].distance_km === 'number' ? Math.max(0, pts[i].distance_km! - pts[i - 1].distance_km!) : hav(pts[i - 1], pts[i])
    t.push(t[i - 1] + (d / SPEED_KMH) * 60)
  }
  return t
}

export function buildPlan(route: MapRoute): Plan | null {
  const pts = [...route.points].sort((a, b) => a.sequence - b.sequence)
  const first = toMin(route.first_departure), last = toMin(route.last_departure), h = route.headway_minutes
  if (pts.length < 2 || first === null || last === null || !h || h <= 0) return null
  const t = stopTimes(pts), total = t[t.length - 1]
  if (!(total > 0)) return null
  const rev = [...pts].reverse()
  return { route, first, last: last < first ? last + DAY : last, headway: h, paths: {
    out: { dir: 'out', stops: pts, t, total, toward: pts[pts.length - 1].stop_name },
    in: { dir: 'in', stops: rev, t: t.map(x => total - x).reverse(), total, toward: pts[0].stop_name } } }
}
export const buildPlans = (routes: MapRoute[]) => routes.map(buildPlan).filter((p): p is Plan => !!p)

/** Karachi midnight (as epoch ms) for the calendar day containing `now`. */
export const khiMidnight = (now: number) => Math.floor((now + KHI) / (DAY * MIN)) * DAY * MIN - KHI
const shiftOf = (p: Plan, dir: Dir) => (dir === 'in' ? p.headway / 2 : 0)

/** Departure times (epoch ms) of trips whose [dep, dep+total] window overlaps [from, to]. */
export function departures(p: Plan, dir: Dir, from: number, to: number): number[] {
  const out: number[] = [], total = p.paths[dir].total, sh = shiftOf(p, dir)
  for (let day = -1; day <= 1; day++) {
    const base = khiMidnight(from) + day * DAY * MIN
    const k0 = Math.max(0, Math.ceil((((from - base) / MIN) - total - p.first - sh) / p.headway))
    for (let k = k0; ; k++) {
      const dep = p.first + sh + k * p.headway
      if (dep > p.last + sh) break
      const ms = base + dep * MIN
      if (ms > to) break
      if (ms + total * MIN >= from) out.push(ms)
    }
  }
  return [...new Set(out)].sort((a, b) => a - b)
}

const smooth = (k: number) => k * k * (3 - 2 * k)
export interface Where { lat: number; lng: number; heading: number; seg: number; atStop: boolean; progress: number }
/** Position of a bus `e` minutes after it left its terminal; null when the trip is not running. */
export function whereAt(path: Path, e: number): Where | null {
  if (e < 0 || e > path.total) return null
  const { stops: s, t } = path
  let i = 0
  while (i < t.length - 2 && e >= t[i + 1]) i++
  const a = s[i], b = s[i + 1], span = t[i + 1] - t[i], dwell = i > 0 ? Math.min(DWELL, span * 0.3) : 0
  const heading = (Math.atan2(Math.sin((b.lng - a.lng) * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180),
    Math.cos(a.lat * Math.PI / 180) * Math.sin(b.lat * Math.PI / 180) - Math.sin(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.cos((b.lng - a.lng) * Math.PI / 180)) * 180 / Math.PI + 360) % 360
  const move = e - t[i] - dwell
  if (move <= 0) return { lat: a.lat, lng: a.lng, heading, seg: i + 1, atStop: i > 0, progress: e / path.total }
  const k = Math.min(1, move / Math.max(1e-6, span - dwell)), m = 0.35 * k + 0.65 * smooth(k)   // gentle ease: slows into each stop
  return { lat: a.lat + (b.lat - a.lat) * m, lng: a.lng + (b.lng - a.lng) * m, heading, seg: i + 1, atStop: false, progress: e / path.total }
}

export interface SimBus { id: string; routeId: number; code: string; dir: Dir; depMs: number; toward: string; lat: number; lng: number; heading: number
  atStop: boolean; nextIdx: number; progress: number }
export const busId = (p: Plan, dir: Dir, depMs: number) => `${p.route.route_code}|${dir}|${Math.round(depMs / MIN)}`

export function busAt(p: Plan, dir: Dir, depMs: number, now: number): SimBus | null {
  const path = p.paths[dir], w = whereAt(path, (now - depMs) / MIN)
  if (!w) return null
  return { id: busId(p, dir, depMs), routeId: p.route.id, code: p.route.route_code, dir, depMs, toward: path.toward, lat: w.lat, lng: w.lng, heading: w.heading,
    atStop: w.atStop, nextIdx: w.seg, progress: w.progress }
}
export function activeBuses(plans: Plan[], now: number): SimBus[] {
  const out: SimBus[] = []
  for (const p of plans) for (const dir of ['out', 'in'] as Dir[]) for (const dep of departures(p, dir, now, now)) { const b = busAt(p, dir, dep, now); if (b) out.push(b) }
  return out
}
export function parseBusId(id: string, plans: Plan[]): { plan: Plan; dir: Dir; depMs: number } | null {
  const [code, dir, m] = id.split('|'), plan = plans.find(p => p.route.route_code === code)
  return plan && (dir === 'out' || dir === 'in') && Number.isFinite(+m) ? { plan, dir, depMs: +m * MIN } : null
}

export interface Upcoming { stop: MapPoint; etaMin: number; at: number; here: boolean }
/** Stops a bus has not left yet, with minutes until it reaches each one (`here` = standing at it right now). */
export function upcomingStops(p: Plan, dir: Dir, depMs: number, now: number, max = 6): Upcoming[] {
  const path = p.paths[dir], e = (now - depMs) / MIN, out: Upcoming[] = []
  for (let j = 0; j < path.stops.length && out.length < max; j++) {
    const left = path.t[j] + (j > 0 && j < path.stops.length - 1 ? Math.min(DWELL, (path.t[j + 1] - path.t[j]) * 0.3) : 0)
    if (e > left) continue
    out.push({ stop: path.stops[j], etaMin: Math.max(0, path.t[j] - e), at: depMs + path.t[j] * MIN, here: e >= path.t[j] })
  }
  return out
}

export interface Pass { routeId: number; code: string; name: string; dir: Dir; toward: string; depMs: number; at: number; etaMin: number; stopsAway: number; enRoute: boolean; here: boolean }
/** Buses reaching (or just past) one stop: `coming` sorted by arrival, `left` most recent first. */
export function stopBoard(plans: Plan[], stopId: number, now: number, lookAheadMin = 75, lookBackMin = 8): { coming: Pass[]; left: Pass[] } {
  const coming: Pass[] = [], left: Pass[] = []
  for (const p of plans) for (const dir of ['out', 'in'] as Dir[]) {
    const path = p.paths[dir], j = path.stops.findIndex(s => s.stop_id === stopId)
    if (j < 0) continue
    for (const dep of departures(p, dir, now - (lookBackMin + path.t[j]) * MIN, now + (lookAheadMin) * MIN)) {
      const at = dep + path.t[j] * MIN, eta = (at - now) / MIN
      if (eta > lookAheadMin || eta < -lookBackMin) continue
      const e = (now - dep) / MIN, enRoute = e >= 0
      const lastIdx = enRoute ? (() => { let i = 0; while (i < path.t.length - 1 && path.t[i + 1] <= e) i++; return i })() : -1
      const dwell = j > 0 && j < path.stops.length - 1 ? Math.min(DWELL, (path.t[j + 1] - path.t[j]) * 0.3) : 0
      const row: Pass = { routeId: p.route.id, code: p.route.route_code, name: p.route.route_name, dir, toward: path.toward, depMs: dep, at, etaMin: Math.max(0, eta),
        stopsAway: Math.max(0, j - lastIdx - 1), enRoute, here: eta <= 0 && eta > -dwell }
      if (eta > 0 || row.here) coming.push(row); else left.push({ ...row, etaMin: -eta - dwell })
    }
  }
  coming.sort((a, b) => a.at - b.at); left.sort((a, b) => a.etaMin - b.etaMin)
  return { coming, left }
}

/** First departure of the next service day (or later today), for the "no buses right now" message. */
export const serviceWindow = (plans: Plan[]) => plans.length ? { first: Math.min(...plans.map(p => p.first)), last: Math.max(...plans.map(p => p.last % DAY || p.last)) } : null
export const fmtClock = (ms: number) => new Date(ms).toLocaleTimeString('en-PK', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })
export const hhmm = (m: number) => { const x = ((m % DAY) + DAY) % DAY, h = Math.floor(x / 60), mm = x % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
