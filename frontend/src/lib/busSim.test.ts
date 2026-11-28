import { describe, expect, it } from 'vitest'
import type { MapRoute } from './api'
import { activeBuses, buildPlan, khiMidnight, stopBoard, upcomingStops, whereAt } from './busSim'

const pt = (id: number, seq: number, lat: number, off: number) => ({ stop_id: id, stop_name: `S${id}`, lat, lng: 67, sequence: seq, distance_km: off / 4, offset_min: off })
const route: MapRoute = { id: 1, route_code: 'R1', route_name: 'Test', transport_type: 'red_bus', headway_minutes: 15, first_departure: '07:00', last_departure: '22:00',
  points: [pt(1, 1, 24.80, 0), pt(2, 2, 24.82, 10), pt(3, 3, 24.84, 20), pt(4, 4, 24.86, 40)] }
const plan = buildPlan(route)!
const noon = khiMidnight(Date.UTC(2026, 10, 28, 7, 0)) + 12 * 3600_000   // 12:00 in Karachi

describe('busSim', () => {
  it('needs timing data', () => { expect(buildPlan({ ...route, headway_minutes: null })).toBeNull() })
  it('reaches every stop exactly at its timetable offset', () => {
    const w = whereAt(plan.paths.out, 20)!
    expect(w.lat).toBeCloseTo(24.84, 4)
    expect(whereAt(plan.paths.out, 40.01)).toBeNull()
  })
  it('stands at a stop, then moves on smoothly (never jumps backwards)', () => {
    expect(whereAt(plan.paths.out, 10.1)!.atStop).toBe(true)
    let prev = 24.8
    for (let e = 0; e <= 40; e += 0.25) { const w = whereAt(plan.paths.out, e)!; expect(w.lat).toBeGreaterThanOrEqual(prev - 1e-9); prev = w.lat }
  })
  it('return trips run the same stops backwards', () => {
    expect(plan.paths.in.stops[0].stop_id).toBe(4)
    expect(whereAt(plan.paths.in, 0)!.lat).toBeCloseTo(24.86, 4)
    expect(whereAt(plan.paths.in, 40)!.lat).toBeCloseTo(24.80, 4)
  })
  it('keeps buses spaced by the headway in each direction', () => {
    const out = activeBuses([plan], noon).filter(b => b.dir === 'out')
    expect(out.length).toBe(3)                       // 40 min trip / 15 min headway
    const deps = out.map(b => b.depMs).sort((a, b) => a - b)
    expect(deps[1] - deps[0]).toBe(15 * 60_000)
  })
  it('no buses outside service hours', () => { expect(activeBuses([plan], khiMidnight(noon) + 3 * 3600_000)).toHaveLength(0) })
  it('bus card and stop board agree on the arrival time', () => {
    const b = activeBuses([plan], noon).filter(x => x.dir === 'out')[0]
    const up = upcomingStops(plan, 'out', b.depMs, noon).find(u => u.stop.stop_id === 4)!
    const row = stopBoard([plan], 4, noon).coming.find(c => c.depMs === b.depMs && c.dir === 'out')!
    expect(row.at).toBe(up.at)
    expect(row.etaMin).toBeCloseTo(up.etaMin, 6)
  })
  it('separates buses that already left from buses still coming', () => {
    const { coming, left } = stopBoard([plan], 2, noon)
    expect(coming.every(c => c.etaMin >= 0)).toBe(true)
    expect(left.every(c => c.etaMin >= 0 && c.etaMin <= 8)).toBe(true)
    expect(coming.map(c => c.at)).toEqual([...coming.map(c => c.at)].sort((a, b) => a - b))
  })
})
