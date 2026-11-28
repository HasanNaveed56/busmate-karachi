import { expect, test } from 'vitest'
import { distM, sortReminders, stepTrip, type TripState } from './tripLogic'

const P = (lat: number, lng: number, kind: 'change' | 'dest' = 'dest') => ({ name: 'X', lat, lng, kind })
const mv = (m: number) => m / 111_320   // metres -> degrees of latitude

test('distance is about right', () => expect(Math.round(distM({ lat: 24.86, lng: 67 }, { lat: 24.87, lng: 67 }))).toBeGreaterThan(1100))
test('far away: nothing happens', () => {
  const s: TripState = { points: [P(24.9, 67)], idx: 0, approached: false }
  expect(stepTrip(s, { lat: 24.8, lng: 67 }, 400).events).toEqual([])
})
test('approach once, then arrive and finish', () => {
  let s: TripState = { points: [P(24.9, 67)], idx: 0, approached: false }
  let r = stepTrip(s, { lat: 24.9 - mv(800), lng: 67 }, 400); expect(r.events.map(e => e.type)).toEqual(['approach']); s = r.state
  r = stepTrip(s, { lat: 24.9 - mv(700), lng: 67 }, 400); expect(r.events).toEqual([])                       // no second "approach"
  r = stepTrip(r.state, { lat: 24.9 - mv(100), lng: 67 }, 400); expect(r.events.map(e => e.type)).toEqual(['arrive', 'done'])
})
test('change stop moves on to the final stop', () => {
  const s: TripState = { points: [P(24.9, 67, 'change'), P(25, 67)], idx: 0, approached: false }
  const r = stepTrip(s, { lat: 24.9, lng: 67 }, 400)
  expect(r.events.map(e => e.type)).toEqual(['arrive']); expect(r.state.idx).toBe(1)
})
test('bad GPS accuracy is ignored', () => {
  const s: TripState = { points: [P(24.9, 67)], idx: 0, approached: false }
  expect(stepTrip(s, { lat: 24.9, lng: 67, accuracy: 900 }, 400).events).toEqual([])
})
test('reminder fires 5 min before, drops stale ones', () => {
  const r = (at: number) => ({ id: String(at), routeId: 1, routeCode: 'R1', stopId: 1, stopName: 'S', at, lead: 5 })
  const now = 1_000_000_000
  const { fire, keep } = sortReminders([r(now + 4 * 60_000), r(now + 6 * 60_000), r(now - 11 * 60_000)], now)
  expect(fire.length).toBe(1); expect(keep.length).toBe(1)
})
