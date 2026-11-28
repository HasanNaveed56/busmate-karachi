import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { addFavorite, fetchFavorites, getToken, removeFavorite, type Favorites } from './api'

interface Ctx { signedIn: boolean; loading: boolean; favs: Favorites; isRoute: (id: number) => boolean; isStop: (id: number) => boolean
  toggle: (kind: 'routes' | 'stops', id: number) => Promise<'added' | 'removed'>; reload: () => void }
const empty: Favorites = { routes: [], stops: [] }
const FavCtx = createContext<Ctx>({ signedIn: false, loading: false, favs: empty, isRoute: () => false, isStop: () => false, toggle: async () => 'added', reload: () => {} })
export const useFavorites = () => useContext(FavCtx)

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [favs, setFavs] = useState<Favorites>(empty), [signedIn, setSignedIn] = useState(!!getToken()), [loading, setLoading] = useState(false)
  const reload = useCallback(() => {
    const has = !!getToken(); setSignedIn(has)
    if (!has) return setFavs(empty)
    setLoading(true)
    fetchFavorites().then(setFavs).catch(() => setFavs(empty)).finally(() => setLoading(false))
  }, [])
  useEffect(() => { reload(); window.addEventListener('bm-auth', reload); return () => window.removeEventListener('bm-auth', reload) }, [reload])

  const isRoute = (id: number) => favs.routes.some(r => r.id === id), isStop = (id: number) => favs.stops.some(s => s.id === id)
  const toggle: Ctx['toggle'] = async (kind, id) => {
    const on = kind === 'routes' ? isRoute(id) : isStop(id)
    await (on ? removeFavorite(kind, id) : addFavorite(kind, id))
    const next = await fetchFavorites(); setFavs(next)     // re-read so the list always matches the server
    return on ? 'removed' : 'added'
  }
  return <FavCtx.Provider value={{ signedIn, loading, favs, isRoute, isStop, toggle, reload }}>{children}</FavCtx.Provider>
}
