import type { MapRoute } from './api'

// Every route gets its own colour so a bus on the map is recognisable at a glance. Red buses (R1…) and EV buses use separate palettes.
const RED = ['#F5A623', '#F57C00', '#1A237E', '#0288D1', '#D81B60', '#8E24AA', '#00897B', '#7CB342', '#6D4C41', '#E53935', '#546E7A', '#B8A000', '#00ACC1', '#5E35B1']
const EV = ['#059669', '#14B8A6', '#65A30D', '#2563EB', '#9333EA', '#0EA5E9']
const num = (code: string) => parseInt(code.replace(/\D+/g, ''), 10) || 0
const byNumber = (a: MapRoute, b: MapRoute) => num(a.route_code) - num(b.route_code) || a.route_code.localeCompare(b.route_code)

export interface RouteGroups { red: MapRoute[]; ev: MapRoute[]; colorOf: (id: number) => string }
export function groupRoutes(routes: MapRoute[]): RouteGroups {
  const ev = routes.filter(r => r.transport_type === 'ev_bus').sort(byNumber)
  const red = routes.filter(r => r.transport_type !== 'ev_bus').sort(byNumber)
  const colors = new Map<number, string>()
  red.forEach((r, i) => colors.set(r.id, RED[i % RED.length]))
  ev.forEach((r, i) => colors.set(r.id, EV[i % EV.length]))
  return { red, ev, colorOf: id => colors.get(id) ?? '#D62828' }
}
