import { useEffect, useState, type FormEvent } from 'react'
import { useToast } from '../components/Toast'
import FareTimings from '../components/FareTimings'
import { fetchMe, getToken, loginUser, registerUser, setToken } from '../lib/api'
import { useT } from '../lib/i18n'

export default function Profile() {
  const toast = useToast(), { t } = useT()
  const [user, setUser] = useState<string | null>(null), [mode, setMode] = useState<'login' | 'register'>('login')
  const [u, setU] = useState(''), [p, setP] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (getToken()) fetchMe().then(m => setUser(m.username)).catch(() => setToken(null)) }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true)
    try {
      const r = await (mode === 'login' ? loginUser : registerUser)(u.trim(), p)
      setToken(r.token); setUser(r.username); setP('')
      toast(mode === 'login' ? t('p.welcome', { u: r.username }) : t('p.created'), 'success')
    } catch (err) { toast((err as Error).message, 'error') } finally { setBusy(false) }
  }
  const input = 'w-full h-12 rounded-xl border border-slate-200 dark:border-slate-600 bg-transparent px-3 text-sm outline-none focus:border-brand'
  return (<section className={`p-4 ${user ? 'max-w-lg' : 'max-w-sm'}`}>
    <h1 className="text-2xl font-bold">{t('p.title')}</h1>
    {user ? (<div className="mt-4 rounded-2xl bg-white dark:bg-slate-800 shadow p-5 animate-pop">
      <div className="w-14 h-14 rounded-full bg-brand text-white grid place-items-center text-2xl font-bold">{user[0].toUpperCase()}</div>
      <p className="mt-3 font-semibold">{user}</p><p className="text-sm text-slate-500">{t('p.below')}</p>
      <button onClick={() => { setToken(null); setUser(null); toast(t('p.out')) }} className="mt-4 h-12 w-full rounded-xl border border-brand text-brand font-semibold active:scale-95 transition-transform">{t('p.signout')}</button></div>) : null}
    {user && <FareTimings/>}
    {!user && (<form onSubmit={submit} className="mt-4 rounded-2xl bg-white dark:bg-slate-800 shadow p-5 grid gap-3 animate-pop">
      <div className="flex rounded-xl bg-slate-100 dark:bg-slate-700 p-1 text-sm font-semibold">
        {(['login', 'register'] as const).map(m => <button type="button" key={m} onClick={() => setMode(m)} className={`flex-1 py-2.5 rounded-lg transition ${mode === m ? 'bg-white dark:bg-slate-900 shadow' : ''}`}>{m === 'login' ? t('p.signin') : t('p.create')}</button>)}</div>
      <input className={input} placeholder={t('p.user')} autoComplete="username" value={u} onChange={e => setU(e.target.value)} required minLength={3} maxLength={30}/>
      <input className={input} type="password" placeholder={t('p.pass')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={p} onChange={e => setP(e.target.value)} required minLength={8}/>
      <button disabled={busy} className="h-12 rounded-xl bg-brand text-white font-semibold active:scale-95 transition-transform disabled:opacity-60">{busy ? t('p.wait') : mode === 'login' ? t('p.signin') : t('p.create')}</button>
      <p className="text-xs text-slate-500">{t('p.note')}</p></form>)}
  </section>)
}
