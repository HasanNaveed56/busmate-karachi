import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import BusCard from '../components/BusCard'
import JourneyResults from '../components/JourneyResults'
import LiveBuses from '../components/LiveBuses'
import NextBus from '../components/NextBus'
import RoutePanel from '../components/RoutePanel'
import WhereToCard from '../components/WhereToCard'
import Sheet from '../components/Sheet'
import { useToast } from '../components/Toast'
import { useT } from '../lib/i18n'
import { fetchLiveBuses, fetchNearbyStopsWide, getMapRoutes, type Journey, type LiveBus, type MapRoute, type NearbyStop, type Stop } from '../lib/api'
import { activeBuses, buildPlans, hhmm, serviceWindow } from '../lib/busSim'
import { groupRoutes } from '../lib/routeColors'

const KHI: L.LatLngTuple = [24.8607, 67.0011], RED = '#D62828'
const arrow = (deg: number) => L.divIcon({ className: '', iconSize: [40, 40], iconAnchor: [20, 20],
  html: `<div style="transform:rotate(${deg}deg);transition:transform .3s"><svg width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="rgba(37,99,235,.2)"/><path d="M20 6 30 33 20 27 10 33z" fill="#2563EB" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg></div>` })
// Bus "sticker": coloured rounded badge with a bus glyph and the route code
const busIcon = (code: string, color: string, on = false) => L.divIcon({ className: '', iconSize: [44, 44], iconAnchor: [22, 22],
  html: `<div style="width:44px;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35));${on ? 'transform:scale(1.25);' : ''}">
    <div style="background:${color};border:${on ? '3px solid #14213D' : '2px solid #fff'};border-radius:10px;padding:2px 3px;line-height:0">
      <svg width="26" height="22" viewBox="0 0 26 22"><rect x="2" y="1" width="22" height="15" rx="3" fill="#fff"/><rect x="4" y="3" width="8" height="6" rx="1" fill="${color}"/><rect x="14" y="3" width="8" height="6" rx="1" fill="${color}"/><rect x="2" y="11" width="22" height="2" fill="${color}"/><circle cx="8" cy="18" r="2.6" fill="#14213D" stroke="#fff" stroke-width="1"/><circle cx="18" cy="18" r="2.6" fill="#14213D" stroke="#fff" stroke-width="1"/></svg></div>
    <div style="margin-top:1px;background:#14213D;color:#fff;font:700 10px/1 Inter,system-ui,sans-serif;border-radius:6px;padding:2px 4px">${code}</div></div>` })
const asStop = (id: number, name: string, lat: number, lng: number): Stop => ({ id, stop_code: '', stop_name: name, latitude: lat, longitude: lng, address: null, landmark: null })

export default function MapPage() {
  const [q] = useSearchParams(), toast = useToast(), { t, arrow: arr } = useT()
  const el = useRef<HTMLDivElement>(null), map = useRef<L.Map | null>(null)
  const routeLayer = useRef(L.layerGroup()), nearLayer = useRef(L.layerGroup()), liveLayer = useRef(L.layerGroup()), pickLayer = useRef(L.layerGroup()), stopLayer = useRef(L.layerGroup()), syncDots = useRef<() => void>(() => {}), dotsAlways = useRef(false)
  const userMarker = useRef<L.Marker | null>(null), watch = useRef<number | null>(null)
  const busMarkers = useRef(new Map<string, { m: L.Marker; code: string; color: string; on: boolean; real?: { from: L.LatLng; to: L.LatLngTuple; t0: number } }>())
  const [routes, setRoutes] = useState<MapRoute[]>([]), groups = useMemo(() => groupRoutes(routes), [routes])
  const [selected, setSelectedRaw] = useState<Set<number>>(() => new Set(Number(q.get('route')) ? [Number(q.get('route'))] : []))
  const [panel, setPanelRaw] = useState(false), [card, setCardRaw] = useState(false), [showBuses, setShowBuses] = useState(true)   // the "Where to?" form starts closed: the map is the first thing people see
  const [liveOpen, setLiveRaw] = useState(false), [realBuses, setRealBuses] = useState<LiveBus[]>([])
  const [busInfo, setBusInfo] = useState<{ n: number; estimated: boolean } | null>(null), plans = useMemo(() => buildPlans(routes), [routes])
  const [busSel, setBusSel] = useState<string | null>(null), [follow, setFollow] = useState(false), busSelRef = useRef<string | null>(null), followRef = useRef(false)
  busSelRef.current = busSel; followRef.current = follow
  const [sel, setSel] = useState<Stop | null>(null), [ask, setAsk] = useState(false), [near, setNear] = useState<NearbyStop[] | null>(null)
  const [from, setFrom] = useState<Stop | null>(null), [to, setTo] = useState<Stop | null>(null), [picking, setPicking] = useState<'from' | 'to' | null>(null), [trip, setTrip] = useState(false)
  const fitNext = useRef(!!Number(q.get('route'))), fillNext = useRef(false), pickRef = useRef(picking), routesRef = useRef(routes)
  pickRef.current = picking; routesRef.current = routes
  // On a phone the card and the route list would cover each other, so only one is open at a time (on a wide screen both fit).
  const phone = () => window.innerWidth < 768
  const setPanel = (v: boolean) => { setPanelRaw(v); if (v) { setLiveRaw(false); if (phone()) setCardRaw(false) } }
  const setLive = (v: boolean) => { setLiveRaw(v); if (v) { setPanelRaw(false); setCardRaw(false) } }
  const setCard = (v: boolean) => { setCardRaw(v); if (v) { setLiveRaw(false); if (phone()) setPanelRaw(false) } }
  const codeOf = useMemo(() => { const m = new Map(routes.map(r => [r.id, r.route_code])); return (id: number) => m.get(id) ?? '' }, [routes])
  const setSelected = (s: Set<number>) => { fitNext.current = false; setSelectedRaw(s) }

  useEffect(() => {   // create the map once
    const m = L.map(el.current!, { zoomControl: false }).setView(KHI, 11)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(m)
    if (!L.Browser.mobile) L.control.zoom({ position: 'bottomright' }).addTo(m)   // phones pinch to zoom; the buttons would only take space
    routeLayer.current.addTo(m); nearLayer.current.addTo(m); pickLayer.current.addTo(m); liveLayer.current.addTo(m)
    // Stop dots: always for 1-2 chosen routes, otherwise only when zoomed in (hundreds of dots make the map unreadable)
    syncDots.current = () => { const on = m.getZoom() >= 13 || dotsAlways.current || !!pickRef.current, has = m.hasLayer(stopLayer.current); if (on && !has) stopLayer.current.addTo(m); else if (!on && has) m.removeLayer(stopLayer.current) }
    m.on('zoomend', () => syncDots.current())
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current!)   // keeps the map correct when the phone rotates or its toolbar shows/hides
    m.on('click', e => {   // "Map" button: the tap picks the closest bus stop
      const which = pickRef.current; if (!which) return
      let best: { d: number; p: MapRoute['points'][number] } | null = null
      for (const r of routesRef.current) for (const p of r.points) { const d = e.latlng.distanceTo([p.lat, p.lng]); if (!best || d < best.d) best = { d, p } }
      if (!best || best.d > 1500) return toast(t('m.pickNone'), 'info')
      const st = asStop(best.p.stop_id, best.p.stop_name, best.p.lat, best.p.lng)
      which === 'from' ? setFrom(st) : setTo(st); setPicking(null); setCardRaw(true); toast(t('m.picked', { name: st.stop_name }), 'success')
    })
    m.on('dragstart', () => setFollow(false))
    map.current = m
    return () => { ro.disconnect(); if (watch.current !== null) navigator.geolocation.clearWatch(watch.current); m.remove() }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { el.current && (el.current.style.cursor = picking ? 'crosshair' : ''); syncDots.current() }, [picking])
  useEffect(() => {   // tell the CSS how tall the sticky header is (it grows when the offline bar shows) so the map fits the screen exactly
    const h = document.querySelector('header'); if (!h) return
    const set = () => document.documentElement.style.setProperty('--hdr', `${h.getBoundingClientRect().height}px`)
    set(); const ro = new ResizeObserver(set); ro.observe(h)
    return () => { ro.disconnect(); document.documentElement.style.removeProperty('--hdr') }
  }, [])
  useEffect(() => {
    getMapRoutes().then(r => {
      setRoutes(r)
      if (!q.get('route')) { fitNext.current = false; setSelectedRaw(new Set(r.map(x => x.id))) }   // by default every route line is drawn; a ?route= link shows just that one
    }).catch(e => toast(e.message, 'error'))
  }, [toast])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {   // only the ticked routes are drawn, each in its own colour (stop-to-stop lines, not road geometry)
    const g = routeLayer.current, sg = stopLayer.current, w = selected.size > 3 ? 4 : 5; g.clearLayers(); sg.clearLayers()
    const all: L.LatLngTuple[] = []
    routes.filter(r => selected.has(r.id)).forEach(r => {
      const pts = r.points.map(p => [p.lat, p.lng] as L.LatLngTuple), color = groups.colorOf(r.id)
      L.polyline(pts, { color: '#fff', weight: w + 4, opacity: 0.9 }).addTo(g)           // white outline keeps overlapping routes readable
      L.polyline(pts, { color, weight: w, opacity: 0.95 }).bindTooltip(`${r.route_code} — ${r.route_name}`, { sticky: true }).addTo(g)
      r.points.forEach(p => L.circleMarker([p.lat, p.lng], { radius: 5, color, weight: 3, fillColor: '#fff', fillOpacity: 1 })
        .on('click', () => { if (!pickRef.current) setSel(asStop(p.stop_id, p.stop_name, p.lat, p.lng)) }).addTo(sg))
      all.push(...pts)
    })
    dotsAlways.current = selected.size > 0 && selected.size <= 2; syncDots.current()
    if (all.length) {   // bring the ticked routes into view (a plain zoom/pan is left alone when they are already visible)
      const b = L.latLngBounds(all)
      if (fitNext.current || !map.current?.getBounds().contains(b)) map.current?.fitBounds(b, { padding: [50, 50], maxZoom: 15 })
      fitNext.current = false
    }
  }, [routes, selected, groups])

  const locate = useCallback((fill = false) => {
    if (!navigator.geolocation) return toast(t('home.noLoc'), 'error')
    toast(t('m.finding'))
    const onPos = (p: GeolocationPosition, first: boolean) => {
      const ll: L.LatLngTuple = [p.coords.latitude, p.coords.longitude], deg = p.coords.heading ?? 0
      if (!userMarker.current) userMarker.current = L.marker(ll, { icon: arrow(deg), zIndexOffset: 1000 }).addTo(map.current!)
      else { userMarker.current.setLatLng(ll); userMarker.current.setIcon(arrow(deg)) }
      if (!first) return
      fetchNearbyStopsWide(ll[0], ll[1]).then(({ stops: n, radius }) => {
        setNear(n)
        if (fill && n[0]) { setFrom(n[0]); toast(t('home.nearest', { name: n[0].stop_name, m: Math.round(n[0].distance_km * 1000) }), 'success') }
        if (n.length) map.current?.fitBounds([ll, ...n.slice(0, 6).map(s => [s.latitude, s.longitude] as L.LatLngTuple)], { padding: [60, 60], maxZoom: 16 })
        else { map.current?.setView(ll, 15); toast(t('m.noneNear'), 'info') }
        if (radius > 1.5 && n.length) toast(`${Math.round(n[0].distance_km * 10) / 10} km`, 'info')
      }).catch(e => toast(e.message, 'error'))
    }
    let first = true
    navigator.geolocation.getCurrentPosition(p => {
      onPos(p, true); first = false
      if (watch.current === null) watch.current = navigator.geolocation.watchPosition(x => onPos(x, first), undefined, { enableHighAccuracy: true })
    }, err => toast(err.code === 1 ? t('m.blocked') : t('m.noLoc'), 'error'), { enableHighAccuracy: true, timeout: 10000 })
  }, [toast, t])

  const findNearby = useCallback((fill = false) => {   // always explain first, unless permission is already granted
    fillNext.current = fill
    if (!navigator.permissions) return setAsk(true)
    navigator.permissions.query({ name: 'geolocation' }).then(r => (r.state === 'granted' ? locate(fill) : setAsk(true))).catch(() => setAsk(true))
  }, [locate])
  useEffect(() => { if (q.get('nearby')) findNearby() }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {   // nearby stops = big red dots
    const g = nearLayer.current; g.clearLayers()
    near?.forEach(s => L.circleMarker([s.latitude, s.longitude], { radius: 10, color: '#fff', weight: 3, fillColor: RED, fillOpacity: 1 })
      .bindTooltip(`${s.stop_name} · ${Math.round(s.distance_km * 1000)} m`).on('click', () => setSel(s)).addTo(g))
  }, [near])

  useEffect(() => {   // chosen start / destination markers
    const g = pickLayer.current; g.clearLayers()
    const pin = (s: Stop, bg: string) => L.marker([s.latitude, s.longitude], { zIndexOffset: 900, icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11],
      html: `<div style="width:22px;height:22px;border-radius:50%;background:${bg};border:4px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>` }) }).bindTooltip(s.stop_name).addTo(g)
    if (from) pin(from, '#0A84FF'); if (to) pin(to, RED)
  }, [from, to])

  useEffect(() => {   // buses of the ticked routes: real GPS when a feed exists, otherwise the timetable simulation (moves every frame, never jumps)
    const g = liveLayer.current, markers = busMarkers.current, mine = plans.filter(p => selected.has(p.route.id))
    if (busSelRef.current && !mine.some(p => p.route.route_code === busSelRef.current!.split('|')[0])) setBusSel(null)   // its route was un-ticked
    if (!showBuses || selected.size === 0) { g.clearLayers(); markers.clear(); setBusInfo(null); return }
    let stop = false, real: LiveBus[] = [], lastN = -1, lastFollow = 0, raf = 0, last = 0
    const POLL = 8000
    const upsert = (id: string, lat: number, lng: number, code: string, color: string, now: number, isReal?: LiveBus) => {
      const on = busSelRef.current === id, e = markers.get(id)
      if (!e) {
        const m = L.marker([lat, lng], { icon: busIcon(code, color, on), zIndexOffset: 500 }).addTo(g)
        if (isReal) m.bindPopup(`<b>${isReal.vehicle_code}</b><br/>${t('m.gpsAt', { t: new Date(isReal.recorded_at + 'Z').toLocaleTimeString('en-PK', { timeZone: 'Asia/Karachi' }) })}`)
        else m.on('click', () => { setBusSel(id); setCardRaw(false); setPanelRaw(false); setSel(null) })
        markers.set(id, { m, code, color, on, real: isReal ? { from: m.getLatLng(), to: [lat, lng], t0: now } : undefined }); return
      }
      if (e.on !== on) { e.on = on; e.m.setIcon(busIcon(code, color, on)); e.m.setZIndexOffset(on ? 900 : 500) }
      if (isReal) { if (e.real && (e.real.to[0] !== lat || e.real.to[1] !== lng)) e.real = { from: e.m.getLatLng(), to: [lat, lng], t0: now } }
      else e.m.setLatLng([lat, lng])
    }
    const tick = () => {
      const now = Date.now(), keep = new Set<string>()
      if (real.length) real.forEach(x => { const id = x.vehicle_code; keep.add(id); upsert(id, x.latitude, x.longitude, byCode.get(x.route_id!) ?? x.vehicle_code, groups.colorOf(x.route_id!), now, x) })
      else activeBuses(mine, now).forEach(b => { keep.add(b.id); upsert(b.id, b.lat, b.lng, b.code, groups.colorOf(b.routeId), now) })
      markers.forEach((e, id) => {
        if (!keep.has(id)) { g.removeLayer(e.m); markers.delete(id) }
        else if (e.real) { const k = Math.min(1, (now - e.real.t0) / POLL); e.m.setLatLng([e.real.from.lat + (e.real.to[0] - e.real.from.lat) * k, e.real.from.lng + (e.real.to[1] - e.real.from.lng) * k]) }
      })
      if (lastN !== keep.size) { lastN = keep.size; setBusInfo({ n: keep.size, estimated: !real.length }) }
      const sel = busSelRef.current && markers.get(busSelRef.current)
      if (sel && followRef.current && now - lastFollow > 400 && map.current) { lastFollow = now; map.current.setView(sel.m.getLatLng(), map.current.getZoom(), { animate: false }) }
    }
    const byCode = new Map(routesRef.current.map(r => [r.id, r.route_code]))
    const poll = async () => { const r = (await fetchLiveBuses().catch(() => [] as LiveBus[])).filter(x => x.route_id !== null && selected.has(x.route_id)); if (!stop) { real = r; setRealBuses(r) } }
    const frame = (ts: number) => {   // ~11 updates a second when zoomed in; a bus moves under a pixel per second when zoomed out, so 1 a second is plenty there
      if (stop) return
      if (ts - last > ((map.current?.getZoom() ?? 12) < 13 ? 1000 : 90)) { last = ts; tick() }
      raf = requestAnimationFrame(frame)
    }
    tick(); raf = requestAnimationFrame(frame); poll()   // show the simulated buses at once; real GPS (if any) takes over when the first poll returns
    const id = setInterval(poll, POLL)
    return () => { stop = true; clearInterval(id); cancelAnimationFrame(raf) }
  }, [showBuses, selected, groups, plans])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {   // picking a bus: bring it into view, above the card on a phone
    if (!busSel) { setFollow(false); return }
    const e = busMarkers.current.get(busSel), m = map.current; if (!e || !m) return
    const z = Math.max(m.getZoom(), 14), ll = e.m.getLatLng()
    if (phone()) { const p = m.project(ll, z); p.y += 130; m.setView(m.unproject(p, z), z) } else m.setView(ll, z)
  }, [busSel, showBuses])   // eslint-disable-line react-hooks/exhaustive-deps

  const focusBus = (id: string, isReal: boolean) => {   // a row in the live list was tapped: jump to that bus
    setLiveRaw(false); setPanelRaw(false); setCardRaw(false); setSel(null); setShowBuses(true)
    if (!isReal) return setBusSel(id)   // the card + zoom effect take it from here
    setTimeout(() => { const e = busMarkers.current.get(id), m = map.current; if (e && m) { m.setView(e.m.getLatLng(), Math.max(m.getZoom(), 15)); e.m.openPopup() } }, 50)
  }
  const find = () => {
    if (!from) return toast(t('home.needFrom'), 'error')
    if (!to) return toast(t('home.needTo'), 'error')
    if (from.id === to.id) return toast(t('home.same'), 'error')
    setPicking(null); setCardRaw(false); setTrip(true)   // the form folds away so the result is not hidden behind it
  }
  const onJourney = (j: Journey) => {   // show the buses for the best option on the map
    const best = j.options[0]; if (!best) return
    fitNext.current = true; setShowBuses(true); setSelectedRaw(new Set(best.legs.map(l => l.route_id)))
    toast(t('m.tripRoutes'), 'info')
  }
  const round = 'w-12 h-12 rounded-full bg-white dark:bg-slate-800 shadow-lg grid place-items-center active:scale-90 transition'
  const nBus = showBuses && busInfo ? busInfo.n : null
  return (<section className="p-2 md:p-3">
    <div className="map-h relative z-0 rounded-2xl overflow-hidden shadow-lg">
      <div ref={el} className="absolute inset-0"/>
      <WhereToCard from={from} to={to} setFrom={setFrom} setTo={setTo} open={card} setOpen={setCard} onHere={() => findNearby(true)} picking={picking} onFind={find}
        onPick={k => { const on = picking !== k; setPicking(on ? k : null); if (on && phone()) setCardRaw(false); if (!on) setCardRaw(true) }}/>

      {!card && <button data-tour="live" onClick={() => setLive(!liveOpen)} aria-pressed={liveOpen} aria-label={t('lb.title')}
        className={`absolute z-[1000] top-3 end-3 h-12 ps-3.5 pe-4 rounded-full bg-white dark:bg-slate-800 shadow-lg flex items-center gap-2 font-bold active:scale-95 transition ${liveOpen ? 'ring-2 ring-brand' : ''}`}>
        <span className="relative flex w-3 h-3" aria-hidden><span className={`absolute inset-0 rounded-full bg-brand ${showBuses ? 'animate-ping opacity-60' : 'hidden'}`}/><span className={`relative w-3 h-3 rounded-full ${showBuses ? 'bg-brand' : 'bg-slate-400'}`}/></span>
        {t('lb.chip')}{nBus !== null && <span className="text-brand tabular-nums">{nBus}</span>}</button>}

      <div className="absolute z-[1000] bottom-9 md:bottom-[7.5rem] end-3 flex flex-col gap-2">
        <button onClick={() => findNearby()} aria-label={t('m.locate')} title={t('m.locate')} className={round}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0A84FF" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>
        <button data-tour="layers" onClick={() => setPanel(!panel)} aria-label={t('m.layers')} title={t('m.layers')} aria-expanded={panel} className={`${round} ${panel ? 'ring-2 ring-brand' : ''}`}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="#D62828" stroke="#D62828" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="m12 3 9 4.5-9 4.5-9-4.5z"/><path d="m3 12 9 4.5 9-4.5" fill="none" strokeLinecap="round"/><path d="m3 16.5 9 4.5 9-4.5" fill="none" strokeLinecap="round"/></svg></button></div>
      {panel && <RoutePanel groups={groups} selected={selected} setSelected={setSelected} showBuses={showBuses} setShowBuses={setShowBuses} onClose={() => setPanel(false)}/>}
      {liveOpen && <LiveBuses plans={plans} selected={selected} real={realBuses} codeOf={codeOf} colorOf={groups.colorOf} showBuses={showBuses} setShowBuses={setShowBuses} onPick={focusBus} onClose={() => setLive(false)}/>}

      <div className="absolute bottom-9 md:bottom-3 start-3 end-[4.75rem] md:end-auto md:max-w-sm z-[1000] grid gap-2 pointer-events-none">
        {picking && <p className="animate-pop rounded-xl bg-brand text-white text-sm font-semibold p-3 shadow">{t(picking === 'from' ? 'm.pickFrom' : 'm.pickTo')}</p>}
        {showBuses && busInfo && !busSel && !card && !panel && !liveOpen && <button onClick={() => setLive(true)} className="pointer-events-auto text-start animate-pop rounded-xl bg-white dark:bg-slate-800 text-xs p-2.5 shadow active:scale-[.98] transition-transform">
          {busInfo.n === 0 ? (() => { const w = serviceWindow(plans); return w ? t('m.closedNow', { a: hhmm(w.first), b: hhmm(w.last) }) : t('m.noBus') })()
            : busInfo.estimated ? `${t('m.busesN', { n: busInfo.n })}. ${t('m.tapBus')}` : t('m.gps', { n: busInfo.n })}</button>}
        {routes.length === 0 && <p className="animate-pop rounded-xl bg-white dark:bg-slate-800 text-sm p-3 shadow">{t('m.noRoutes')}</p>}</div>
    </div>
    {busSel && <BusCard id={busSel} plans={plans} color={groups.colorOf(plans.find(p => p.route.route_code === busSel.split('|')[0])?.route.id ?? 0)} following={follow} onFollow={setFollow}
      onRoute={id => { fitNext.current = false; setSelectedRaw(new Set([id])) }} onClose={() => setBusSel(null)}/>}
    {ask && <Sheet title={t('m.locTitle')} onClose={() => setAsk(false)}>
      <p className="text-sm text-slate-600 dark:text-slate-300">{t('m.locWhy')}</p>
      <div className="mt-4 grid gap-2">
        <button onClick={() => { setAsk(false); locate(fillNext.current) }} className="h-12 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform">{t('m.locOn')}</button>
        <button onClick={() => setAsk(false)} className="h-12 rounded-xl border border-slate-300 dark:border-slate-600 font-semibold active:scale-95 transition-transform">{t('m.notNow')}</button></div></Sheet>}
    {sel && <Sheet title={sel.stop_name} onClose={() => setSel(null)}>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <button onClick={() => { setFrom(sel); setSel(null); setCard(true) }} className="h-11 rounded-xl bg-slate-100 dark:bg-slate-700 text-sm font-semibold active:scale-95 transition">{t('sb.fromHere')}</button>
        <button onClick={() => { setTo(sel); setSel(null); setCard(true) }} className="h-11 rounded-xl bg-slate-100 dark:bg-slate-700 text-sm font-semibold active:scale-95 transition">{t('sb.toHere')}</button></div>
      <NextBus stop={sel} onShowRoute={id => { fitNext.current = true; setShowBuses(true); setSelectedRaw(new Set([id])); setSel(null) }}/></Sheet>}
    {trip && from && to && <Sheet title={t('home.journey')} onClose={() => setTrip(false)}>
      <p className="text-sm text-slate-500 mb-3">{from.stop_name} {arr} {to.stop_name}</p>
      <JourneyResults from={from} to={to} onData={onJourney}/></Sheet>}
  </section>)
}
