import { expect, test } from 'vitest'
import type { MapRoute } from './api'
import { groupRoutes } from './routeColors'

const R = (id: number, code: string, type = 'red_bus'): MapRoute => ({ id, route_code: code, route_name: code, transport_type: type, points: [] })
test('red routes sorted by number (R2 before R10), EV kept in their own list', () => {
  const g = groupRoutes([R(1, 'R10'), R(2, 'EV-2', 'ev_bus'), R(3, 'R2'), R(4, 'EV-1', 'ev_bus'), R(5, 'R1')])
  expect(g.red.map(r => r.route_code)).toEqual(['R1', 'R2', 'R10'])
  expect(g.ev.map(r => r.route_code)).toEqual(['EV-1', 'EV-2'])
})
test('every route gets a different colour', () => {
  const rs = [...Array.from({ length: 10 }, (_, i) => R(i + 1, `R${i + 1}`)), ...Array.from({ length: 5 }, (_, i) => R(i + 20, `EV-${i + 1}`, 'ev_bus'))]
  const g = groupRoutes(rs), colors = rs.map(r => g.colorOf(r.id))
  expect(new Set(colors).size).toBe(rs.length)
})
