// First-visit tour + cookie choice. Everything is stored on this device only; if storage is blocked the values live for the session.
const TOUR = 'bm_tour_at', COOKIE = 'bm_cookie'
export const COOKIE_DELAY_MS = 2 * 60_000   // the banner appears this long after the tour ends (or is skipped)
export type Consent = 'accepted' | 'rejected'
const mem: Record<string, string> = {}
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return mem[k] ?? null } }
const write = (k: string, v: string) => { mem[k] = v; try { localStorage.setItem(k, v) } catch { /* blocked: session only */ } }

/** When the tour was finished or skipped (ms), or null if the visitor has not seen it yet. */
export const tourDoneAt = (): number | null => { const v = read(TOUR); return v ? Number(v) || Date.now() : null }
export const finishTour = () => { write(TOUR, String(Date.now())); window.dispatchEvent(new Event('bm-tour-done')) }
export const replayTour = () => { try { localStorage.removeItem(TOUR) } catch { /* ignore */ } delete mem[TOUR]; window.dispatchEvent(new Event('bm-tour-replay')) }

export const getConsent = (): Consent | null => { const v = read(COOKIE); return v === 'accepted' || v === 'rejected' ? v : null }
export const setConsent = (c: Consent) => { write(COOKIE, c); window.dispatchEvent(new Event('bm-consent')) }
/** Optional conveniences (recent trips) are remembered unless the visitor rejected cookies. Language, theme, login and favourites are essential and always kept. */
export const allowsOptional = () => getConsent() !== 'rejected'
