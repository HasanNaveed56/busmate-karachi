import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Route, Routes as RRoutes, useLocation, useNavigate } from 'react-router-dom'
import CookieBanner from './components/CookieBanner'
import Tour from './components/Tour'
import TripBar from './components/TripBar'
import { ToastProvider, useToast } from './components/Toast'
import Home from './pages/Home'
import { FavoritesProvider } from './lib/favorites'
import { I18nProvider, useT } from './lib/i18n'
import { ReminderProvider } from './lib/reminders'
import { SettingsProvider } from './lib/settings'
import { TripProvider } from './lib/trip'
// Every page except Home loads on demand, so the first screen opens quickly on a slow connection.
const RoutesPage = lazy(() => import('./pages/Routes')), ProfilePage = lazy(() => import('./pages/Profile')), FavoritesPage = lazy(() => import('./pages/Favorites'))
const StopPage = lazy(() => import('./pages/StopPage')), SettingsPage = lazy(() => import('./pages/Settings'))
const DriverPage = lazy(() => import('./pages/Driver'))
const MapPage = lazy(() => import('./pages/MapPage'))  // Leaflet loads only when the map opens

const I = ({ children }: { children: ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>)
const icons: Record<string, ReactNode> = {
  Home: <I><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></I>,
  Routes: <I><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H14a4 4 0 0 1 0 8h-4a4 4 0 0 0 0 8"/></I>,
  Map: <I><path d="M9 4 3 6.5v14L9 18l6 2.5 6-2.5v-14L15 6.5z"/><path d="M9 4v14M15 6.5v14"/></I>,
  Favorites: <I><path d="M12 20.5s-8-4.7-8-10.3A4.5 4.5 0 0 1 12 7.6a4.5 4.5 0 0 1 8 2.6c0 5.6-8 10.3-8 10.3z"/></I>,
  Profile: <I><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></I>,
}
const links = [['/', 'Home', 'nav.home'], ['/routes', 'Routes', 'nav.routes'], ['/map', 'Map', 'nav.map'], ['/favorites', 'Favorites', 'nav.favorites'], ['/profile', 'Profile', 'nav.profile']] as const

function ThemeToggle() {
  const [dark, setDark] = useState(() => {
    try { const s = localStorage.getItem('theme'); if (s) return s === 'dark' } catch {}
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch {}
  }, [dark])
  return (<button onClick={() => setDark(!dark)} aria-label={dark ? 'Light mode' : 'Dark mode'}
    className="w-11 h-11 grid place-items-center rounded-full bg-white/15 hover:bg-white/25 transition">
    {dark
      ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>}
  </button>)
}

function GlassNav() {
  const loc = useLocation(), go = useNavigate(), box = useRef<HTMLDivElement>(null), { t } = useT()
  const n = links.length
  const idx = Math.max(0, links.findIndex(([to]) => (to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to))))
  const [drag, setDrag] = useState<number | null>(null)   // bubble position while sliding (0..n-1)
  const st = useRef<{ x: number; moved: boolean } | null>(null)
  const pos = (x: number) => { const r = box.current!.getBoundingClientRect(); return Math.min(n - 1, Math.max(0, ((x - r.left) / r.width) * n - 0.5)) }
  const shown = drag ?? idx
  return (<nav dir="ltr" data-tour="nav" className="md:hidden fixed bottom-4 inset-x-4 z-20 glass rounded-[2rem] p-1.5 select-none" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} aria-label="Main">
    <div ref={box} className="relative flex touch-pan-y cursor-grab active:cursor-grabbing"
      onPointerDown={e => { st.current = { x: e.clientX, moved: false }; box.current!.setPointerCapture(e.pointerId); setDrag(pos(e.clientX)) }}
      onPointerMove={e => { if (!st.current) return; if (Math.abs(e.clientX - st.current.x) > 6) st.current.moved = true; setDrag(pos(e.clientX)) }}
      onPointerUp={e => { if (!st.current) return; st.current = null; const t = Math.round(pos(e.clientX)); setDrag(null); if (t !== idx) { navigator.vibrate?.(8); go(links[t][0]) } }}
      onPointerCancel={() => { st.current = null; setDrag(null) }}>
      <div className="absolute inset-y-0 left-0 glass-active rounded-[1.5rem] pointer-events-none"
        style={{ width: `${100 / n}%`, transform: `translateX(${shown * 100}%) scale(${drag === null ? 1 : 1.08})`,
                 transition: drag === null ? 'transform 420ms cubic-bezier(.34,1.56,.64,1)' : 'none' }}/>
      {links.map(([to, l, k], i) => (
        <button type="button" key={to} aria-current={i === idx ? 'page' : undefined}
          onClick={e => { if (e.detail === 0) go(to) }}
          className={`relative flex-1 flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${Math.round(shown) === i ? 'text-brand dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>
          {icons[l]}{t(k)}</button>))}
    </div></nav>)
}

function useOnline() {
  const [on, setOn] = useState(navigator.onLine)
  useEffect(() => { const u = () => setOn(true), d = () => setOn(false); window.addEventListener('online', u); window.addEventListener('offline', d)
    return () => { window.removeEventListener('online', u); window.removeEventListener('offline', d) } }, [])
  return on
}
const Gear = () => { const { t } = useT(); return (<NavLink to="/settings" aria-label={t('nav.settings')} title={t('nav.settings')}
  className="w-11 h-11 grid place-items-center rounded-full bg-white/15 hover:bg-white/25 transition active:scale-90">
  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></NavLink>) }

function Shell() {
  const loc = useLocation(), { t } = useT(), online = useOnline(), toast = useToast()
  const fire = useCallback((m: string) => toast(m, 'success'), [toast])
  const msg = useCallback((m: string, k?: 'info' | 'success' | 'error') => toast(m, k ?? 'info'), [toast])
  const Loading = <p className="p-6 text-slate-500 animate-pulse">{t('c.loading')}</p>
  return (<ReminderProvider onFire={fire}><TripProvider onMsg={msg}><div className={`min-h-screen md:pb-0 ${loc.pathname === '/map' ? 'pb-0' : 'pb-32'}`}>   {/* the map page reserves the bottom bar itself (see .map-h) so it never scrolls */}
    <header className="bg-brand text-white sticky top-0 z-10"><div className="max-w-5xl mx-auto flex items-center justify-between gap-2 px-4 py-2">
      <b className="font-display text-lg tracking-tight">BusMate Karachi</b>
      <nav data-tour="nav" className="hidden md:flex gap-6 text-sm font-medium">{links.map(([to, , k]) => <NavLink key={to} to={to} className="opacity-90 hover:opacity-100">{t(k)}</NavLink>)}</nav>
      <div data-tour="tools" className="flex items-center gap-1"><Gear/><ThemeToggle/></div></div>
      {!online && <p role="status" className="bg-navy text-white text-xs text-center px-3 py-1.5">{t('c.offline')}</p>}</header>
    <main className="max-w-5xl mx-auto"><div key={loc.pathname} className="animate-fade-up"><Suspense fallback={Loading}><RRoutes location={loc}>
      <Route path="/" element={<Home/>}/><Route path="/routes" element={<RoutesPage/>}/><Route path="/map" element={<MapPage/>}/><Route path="/driver" element={<DriverPage/>}/>
      <Route path="/profile" element={<ProfilePage/>}/><Route path="/favorites" element={<FavoritesPage/>}/><Route path="/stops/:id" element={<StopPage/>}/>
      <Route path="/settings" element={<SettingsPage/>}/><Route path="*" element={<Home/>}/></RRoutes></Suspense></div></main>
    <TripBar/><GlassNav/><Tour/><CookieBanner/>
  </div></TripProvider></ReminderProvider>)
}

export default function App() {
  return (<I18nProvider><SettingsProvider><ToastProvider><FavoritesProvider><Shell/></FavoritesProvider></ToastProvider></SettingsProvider></I18nProvider>)
}
