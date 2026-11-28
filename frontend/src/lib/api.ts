import { tr } from './i18n'
export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'
export type TransportType = 'red_bus' | 'brt' | 'ev_bus' | 'pink_bus' | 'other'
export interface Page<T> { items: T[]; total: number; page: number; page_size: number }
export interface Route { id: number; route_code: string; route_name: string; transport_type: TransportType; origin_name: string
  destination_name: string; direction: string; estimated_duration_minutes: number | null; service_status: string; data_verified: boolean; headway_minutes: number | null; stop_count?: number
  first_departure_time: string | null; last_departure_time: string | null }
export interface Stop { id: number; stop_code: string; stop_name: string; latitude: number; longitude: number; address: string | null; landmark: string | null }
export interface NearbyStop extends Stop { distance_km: number }
export interface RouteStop { stop_sequence: number; distance_from_origin_km: number | null; arrival_offset_minutes: number | null; stop: Stop }
// Same estimate shape as src/lib/arrivals.ts (source <-> estimate_type)
export interface StopArrival { route_id: number; route_code: string; route_name: string; scheduled_arrival: string | null
  minutes_remaining: number | null; estimate_type: 'timetable' | 'frequency' | 'unavailable'; label: string; data_verified: boolean }
export interface TimetableRow { trip_code: string; route_code: string; direction: string; stop_name: string; stop_sequence: number
  arrival_time: string; departure_time: string | null; verified: boolean; service_calendar: string }
export interface Fare { status: 'available' | 'unavailable'; fares: { fare_type: string; amount: string; currency: string }[] }

export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg) } }

async function get<T>(path: string, params: Record<string, string | number | boolean | undefined> = {}, signal?: AbortSignal): Promise<T> {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') qs.set(k, String(v)) })
  let res: Response
  try { res = await fetch(`${API_BASE}${path}${qs.size ? `?${qs}` : ''}`, { signal }) }
  catch (e) { if ((e as Error).name === 'AbortError') throw e; throw new ApiError(0, tr('err.network')) }
  if (!res.ok) throw new ApiError(res.status, res.status === 404 ? tr('c.notFound') : tr('err.server'))
  return res.json() as Promise<T>
}

export const fetchRoutes = (p: { search?: string; transport_type?: string; direction?: string; page?: number; page_size?: number } = {}, signal?: AbortSignal) => get<Page<Route>>('/api/routes', p, signal)
export const fetchRouteDetails = (id: number) => get<Route>(`/api/routes/${id}`)
export const fetchRouteStops = (id: number) => get<RouteStop[]>(`/api/routes/${id}/stops`)
export const fetchStops = (p: { search?: string; route_id?: number; transport_type?: string; page?: number; page_size?: number } = {}, signal?: AbortSignal) => get<Page<Stop>>('/api/stops', p, signal)
export const fetchStopDetails = (id: number) => get<Stop>(`/api/stops/${id}`)
export const fetchStopRoutes = (id: number) => get<Route[]>(`/api/stops/${id}/routes`)
export const fetchStopArrivals = (id: number) => get<StopArrival[]>(`/api/stops/${id}/arrivals`)
export const fetchTimetable = (p: { route_id?: number; stop_id?: number; direction?: string; day?: string }) => get<TimetableRow[]>('/api/timetables', p)
export const fetchNearbyStops = (lat: number, lng: number, radius_km = 1) => get<NearbyStop[]>('/api/stops/nearby', { lat, lng, radius_km })
// Looks close first, then widens, so "nearby stops" never comes back empty just because the nearest stop is 3 km away.
export async function fetchNearbyStopsWide(lat: number, lng: number): Promise<{ stops: NearbyStop[]; radius: number }> {
  for (const radius of [1.5, 5, 15]) {
    const stops = await fetchNearbyStops(lat, lng, radius)
    if (stops.length) return { stops, radius }
  }
  return { stops: [], radius: 15 }
}
export const fetchRouteFare = (id: number) => get<Fare>(`/api/routes/${id}/fare`)

export interface MapPoint { stop_id: number; stop_name: string; lat: number; lng: number; sequence: number; distance_km?: number | null; offset_min?: number | null }
export interface MapRoute { id: number; route_code: string; route_name: string; transport_type: string; points: MapPoint[]
  headway_minutes?: number | null; first_departure?: string | null; last_departure?: string | null }
export interface LiveBus { vehicle_code: string; route_id: number | null; latitude: number; longitude: number; heading: number | null; speed: number | null; recorded_at: string }
export interface EstimatedBus { bus_id: string; route_id: number; route_code: string; route_name: string; transport_type: string; direction: string
  toward: string; latitude: number; longitude: number; heading: number; next_stop: string | null; minutes_to_next: number | null; estimated: boolean }
export const fetchEstimatedBuses = (route_id?: number) => get<EstimatedBus[]>('/api/buses/estimated', { route_id })
export const fetchMapRoutes = () => get<MapRoute[]>('/api/map/routes')
// One shared copy for the map, stop boards and bus cards, so opening a stop never waits on a second download.
let routesCache: { at: number; p: Promise<MapRoute[]> } | null = null
export const getMapRoutes = (): Promise<MapRoute[]> => {
  if (!routesCache || Date.now() - routesCache.at > 120_000) {
    const p = fetchMapRoutes(); routesCache = { at: Date.now(), p }; p.catch(() => { if (routesCache?.p === p) routesCache = null })
  }
  return routesCache.p
}
export const fetchLiveBuses = () => get<LiveBus[]>('/api/buses/live')
/** Driver phone / tracker -> server. Needs the shared tracker key (header), never sent anywhere else. */
export async function postGps(key: string, b: { vehicle_code: string; route_id: number; latitude: number; longitude: number; speed: number | null; heading: number | null }): Promise<void> {
  let res: Response
  try { res = await fetch(`${API_BASE}/api/buses/gps`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Tracker-Key': key }, body: JSON.stringify(b) }) }
  catch { throw new ApiError(0, tr('err.network')) }
  if (res.status === 401) throw new ApiError(401, tr('dr.badKey'))
  if (res.status === 503) throw new ApiError(503, tr('dr.off'))
  if (!res.ok) throw new ApiError(res.status, tr('dr.bad'))
}

// ---- accounts (token kept in localStorage) ----
export const getToken = () => { try { return localStorage.getItem('bm_token') } catch { return null } }
export const setToken = (t: string | null) => { try { t ? localStorage.setItem('bm_token', t) : localStorage.removeItem('bm_token') } catch { /* ignore */ }
  window.dispatchEvent(new Event('bm-auth')) }   // tells the favorites store to reload
async function send<T>(method: string, path: string, body?: unknown, token?: string | null): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
  } catch { throw new ApiError(0, tr('err.network')) }
  if (!res.ok) {
    let msg = tr('err.generic')
    try { const j = await res.json(); if (typeof j.detail === 'string') msg = j.detail; else if (res.status === 422) msg = tr('err.form') } catch { /* ignore */ }
    throw new ApiError(res.status, msg)
  }
  return res.json() as Promise<T>
}
export const registerUser = (username: string, password: string) => send<{ token: string; username: string }>('POST', '/api/auth/register', { username, password })
export const loginUser = (username: string, password: string) => send<{ token: string; username: string }>('POST', '/api/auth/login', { username, password })
export const fetchMe = () => send<{ username: string; role: string }>('GET', '/api/auth/me', undefined, getToken())

// ---- journey planner ----
export interface JourneyLeg { route_id: number; route_code: string; route_name: string; transport_type: string; board_stop: string; alight_stop: string; alight_lat: number; alight_lng: number
  stop_names: string[]; stops_count: number; distance_km: number | null; ride_minutes: number | null; fare: string | null; return_direction: boolean }
export interface JourneyOption { kind: 'direct' | 'transfer'; legs: JourneyLeg[]; transfers: number; transfer_wait_minutes: number | null
  total_minutes: number | null; total_fare: string | null; estimated: boolean; next_bus_minutes: number | null }
export interface Journey { from_stop: Stop; to_stop: Stop; options: JourneyOption[] }
export const fetchJourney = (from_stop: number, to_stop: number) => get<Journey>('/api/journey', { from_stop, to_stop })

// ---- favorites (need sign-in) ----
export interface Favorites { routes: Route[]; stops: Stop[] }
export const fetchFavorites = () => send<Favorites>('GET', '/api/favorites', undefined, getToken())
export const addFavorite = (kind: 'routes' | 'stops', id: number) => send<{ ok: true }>('POST', `/api/favorites/${kind}/${id}`, undefined, getToken())
export const removeFavorite = (kind: 'routes' | 'stops', id: number) => send<{ ok: true }>('DELETE', `/api/favorites/${kind}/${id}`, undefined, getToken())
