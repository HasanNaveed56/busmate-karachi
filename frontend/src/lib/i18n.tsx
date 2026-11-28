import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { S, type Key } from './strings'

export type Lang = 'en' | 'ur' | 'rur'
export const LANGS: { id: Lang; label: string }[] = [{ id: 'en', label: 'English' }, { id: 'ur', label: 'اردو' }, { id: 'rur', label: 'Roman Urdu' }]
const IDX: Record<Lang, 0 | 1 | 2> = { en: 0, ur: 1, rur: 2 }
const load = (): Lang => {
  try { const s = localStorage.getItem('bm_lang'); if (s === 'en' || s === 'ur' || s === 'rur') return s } catch { /* ignore */ }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ur') ? 'ur' : 'en'
}
let current: Lang = load()

/** Translate outside React (api errors, alerts). Inside components use useT() so the screen re-renders on language change. */
export function tr(key: Key, vars?: Record<string, string | number>): string {
  const row = S[key] as readonly string[]
  let s = row[IDX[current]] || row[0]
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: typeof tr; rtl: boolean; arrow: string }
const I18n = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: tr, rtl: false, arrow: '→' })
export const useT = () => useContext(I18n)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setL] = useState<Lang>(current)
  const setLang = useCallback((l: Lang) => { current = l; try { localStorage.setItem('bm_lang', l) } catch { /* ignore */ } setL(l) }, [])
  useEffect(() => {
    const h = document.documentElement
    h.lang = lang === 'ur' ? 'ur' : lang === 'rur' ? 'ur-Latn' : 'en'
    h.dir = lang === 'ur' ? 'rtl' : 'ltr'
  }, [lang])
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (k, v) => tr(k, v), rtl: lang === 'ur', arrow: lang === 'ur' ? '←' : '→' }), [lang, setLang])
  return <I18n.Provider value={value}>{children}</I18n.Provider>
}
