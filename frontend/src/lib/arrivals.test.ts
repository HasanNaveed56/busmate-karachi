import { test, expect } from 'vitest'
import { nextArrivals } from './arrivals'
const svc = { days:[0,1,2,3,4,5,6], first:'06:00', last:'23:30', headwayMin:15, stopOffsetMin:10 }
test('frequency estimate', () => { // 10:07 PKT = 05:07 UTC; 10:00 dep + 10 = 10:10 -> 3 min
  const a = nextArrivals(svc, new Date('2026-11-28T05:07:00Z'), 1)[0]
  expect(a.source).toBe('frequency'); expect(a.minutes).toBe(3)
})
test('past midnight trip still found', () => {
  const s = { ...svc, last:'23:45', stopOffsetMin:30 } // 23:30 dep arrives 00:00, 23:45 dep arrives 00:15 (next day)
  const [a, b] = nextArrivals(s, new Date('2026-11-28T18:55:00Z'), 2) // 23:55 PKT
  expect(a.minutes).toBe(5); expect(b.minutes).toBe(20)
})
test('missing data', () => expect(nextArrivals(undefined)[0].source).toBe('unavailable'))
