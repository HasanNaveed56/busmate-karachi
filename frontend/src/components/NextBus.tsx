    return (<div className="grid gap-3">{w && <p className="text-sm text-slate-600 dark:text-slate-300">{t('sb.closed', { a: hhmm(w.first), b: hhmm(w.last) })}</p>}<ScheduleList stop={stop}/></div>)
  }
  const remind = async (a: Pass) => {
    const r = await rem.toggle({ routeId: a.routeId, routeCode: a.code, stopId: stop.id, stopName: stop.stop_name, at: a.at })
    if (r === 'added') toast(t('nb.remSet', { n: s.lead }), 'success')
    else if (r === 'noPerm') toast(`${t('nb.remSet', { n: s.lead })}. ${t('nb.remNoPerm')}`, 'info')
    else if (r === 'removed') toast(t('nb.remOff'))
    else toast(t('nb.tooSoon', { n: s.lead }), 'info')
  }
  const status = (a: Pass) => a.here ? t('sb.atStop') : !a.enRoute ? t('sb.leaves', { t: fmtClock(a.depMs) }) : a.stopsAway === 0 ? t('sb.next') : t('sb.away', { n: a.stopsAway })
  const pill = (a: Pass) => (<button type="button" disabled={!onShowRoute} onClick={() => onShowRoute?.(a.routeId)} aria-label={onShowRoute ? `${a.code} — ${t('sb.showRoute')}` : a.code}
    className="shrink-0 min-w-[2.75rem] text-center text-white text-sm font-bold rounded-lg px-2 py-1 disabled:cursor-default" style={{ background: colorOf(a.routeId) }}>{a.code}</button>)
  return (<div>
    {board.coming.length > 0 && <>
      <p className="text-xs font-semibold text-slate-500 mb-2">{t('sb.coming')}</p>
      <ul className="grid gap-2">{board.coming.slice(0, 5).map(a => {
        const near = a.here || a.etaMin < 1, on = rem.has(a.routeId, a.at)
        return (<li key={`${a.code}-${a.dir}-${a.depMs}`} className="rounded-xl bg-slate-50 dark:bg-slate-700/40 p-3 flex items-center gap-3">
          {pill(a)}
          <div className="min-w-0 flex-1"><div className="text-sm font-medium truncate">{t('sb.toward', { x: a.toward })}</div><div className="text-xs text-slate-500">{status(a)} · {fmtClock(a.at)}</div></div>
          <div className={`shrink-0 text-end font-semibold tabular-nums ${near ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
            {a.here ? <span className="text-sm">{t('sb.now')}</span> : near ? <span className="text-sm">{t('sb.now')}</span> : <span className="text-xl">{t('sb.min', { n: Math.ceil(a.etaMin) })}</span>}</div>
          <button onClick={() => remind(a)} aria-pressed={on} aria-label={on ? t('nb.remOn') : t('nb.remind')} title={on ? t('nb.remOn') : t('nb.remind')}
            className={`shrink-0 w-11 h-11 rounded-full grid place-items-center active:scale-90 transition ${on ? 'bg-brand text-white' : 'text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-600/60'}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/></svg></button>
        </li>)})}</ul></>}
    {board.left.length > 0 && <>
      <p className="text-xs font-semibold text-slate-500 mt-4 mb-1">{t('sb.left')}</p>
      <ul className="divide-y divide-slate-100 dark:divide-slate-700">{board.left.slice(0, 3).map(a => (
        <li key={`${a.code}-${a.dir}-${a.depMs}`} className="py-2 flex items-center gap-3 text-sm text-slate-500 opacity-80">
          {pill(a)}<span className="min-w-0 flex-1 truncate">{t('sb.toward', { x: a.toward })}</span><span className="shrink-0 text-xs">{t('sb.ago', { n: Math.max(1, Math.round(a.etaMin)) })}</span></li>))}</ul></>}
    <p className="mt-3 text-[11px] text-slate-400">{t('sb.note')}</p>
  </div>)
}
