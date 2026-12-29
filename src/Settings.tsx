import { useState, type FormEvent } from 'react'
import { authMessage } from './authMessage'
import { DEFAULT_LIMITS, subtitleOf, type Area, type Config } from './model'
import { parseNumber } from './entry'
import StatusTag from './StatusTag'
import type { Store } from './store'
import { Icon, Message, Stepper, useConfirm } from './ui'

interface Row { key: string; saved: boolean; name: string; subtitle: string; replaceMm: string; warnMm: string }
const toRow = (a: Area, saved: boolean): Row =>
  ({ key: crypto.randomUUID(), saved, name: a.name, subtitle: subtitleOf(a), replaceMm: String(a.replaceMm), warnMm: String(a.warnMm) })

export default function Settings({ store, config, engineer }: { store: Store; config: Config; engineer: boolean }) {
  const [rows, setRows] = useState<Row[]>(() => config.areas.map((a) => toRow(a, true)))
  const [ask, dialog] = useConfirm()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const attempt = async (f: () => Promise<void>, done: string) => {
    setMessage('')
    setError('')
    try { await f(); setMessage(done) } catch (e) { setError(authMessage(e)) }
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    setMessage('')
    const areas = rows.map((r) => ({ name: r.name.trim(), subtitle: r.subtitle.trim(), replaceMm: parseNumber(r.replaceMm) ?? 0, warnMm: parseNumber(r.warnMm) ?? 0 }))
    if (areas.some((x) => !x.name)) return setError('Every area needs a name.')
    if (new Set(areas.map((x) => x.name.toLowerCase())).size < areas.length) return setError('Two areas have the same name.')
    const range = areas.find((x) => !(x.replaceMm > 0 && x.replaceMm <= 100 && x.warnMm > 0 && x.warnMm <= 100))
    if (range) return setError(`${range.name}: enter both limits, between 0 and 100 mm.`)
    const bad = areas.find((x) => x.warnMm < x.replaceMm)
    if (bad) return setError(`${bad.name}: the low warning must be the same as or above the replace limit.`)
    attempt(async () => {
      await store.saveConfig({ areas }, config)
      setRows((rs) => rs.map((r) => ({ ...r, name: r.name.trim(), saved: true })))
    }, 'Settings saved.')
  }
  const remove = async (r: Row) => {
    if (r.saved && !await ask({ title: `Remove ${r.name}?`, body: 'Technicians will no longer be able to choose it. Its old inspections stay in History. Tap Save changes afterwards to finish.', action: 'Remove', cancel: 'Keep', danger: true })) return
    setRows((rs) => rs.filter((x) => x.key !== r.key))
  }
  const update = (key: string, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const dirty = JSON.stringify(rows.map((r) => [r.name.trim(), r.subtitle.trim(), parseNumber(r.replaceMm), parseNumber(r.warnMm)]))
    !== JSON.stringify(config.areas.map((a) => [a.name, subtitleOf(a), a.replaceMm, a.warnMm]))

  return (
    <>
      <h1>Settings</h1>
      {engineer && <div className="links">
        <a href="#roles"><span className="dot info"><Icon name="people" /></span>User roles</a>
        <a href="#audit"><span className="dot info"><Icon name="log" /></span>Audit log</a>
      </div>}
      {message && <Message ok text={message} onClose={() => setMessage('')} />}
      {error && <Message ok={false} text={error} onClose={() => setError('')} />}
      <form className="card" onSubmit={save} noValidate>
        <h2>Areas and length limits</h2>
        {rows.map((r) => (
          <fieldset key={r.key} aria-label={r.name || 'New area'}>
            <div className="row between nowrap">
              <h3>{r.saved ? r.name : 'New area'}</h3>
              {rows.length > 1 && <button type="button" className="quiet" aria-label={`Remove ${r.name || 'new area'}`} onClick={() => remove(r)}><Icon name="trash" />Remove</button>}
            </div>
            {!r.saved && <label className="field">Area name<input autoFocus maxLength={40} placeholder="For example GT 2" value={r.name} onChange={(e) => update(r.key, { name: e.target.value })} /></label>}
            <label className="field">Sub heading<input maxLength={40} placeholder="For example Steam turbine" value={r.subtitle} onChange={(e) => update(r.key, { subtitle: e.target.value })} /></label>
            <div className="limit"><StatusTag status="replace" /><span>at or below</span><Stepper label={`${r.name} replace limit`} value={r.replaceMm} onValue={(v) => update(r.key, { replaceMm: v })} /></div>
            <div className="limit"><StatusTag status="warn" /><span>at or below</span><Stepper label={`${r.name} low warning`} value={r.warnMm} onValue={(v) => update(r.key, { warnMm: v })} /></div>
          </fieldset>
        ))}
        <div className="two">
          <button type="button" onClick={() => setRows([...rows, toRow({ name: '', ...DEFAULT_LIMITS }, false)])}><Icon name="plus" />Add area</button>
          <button className="primary" disabled={!dirty}>{dirty ? 'Save changes' : 'Saved'}</button>
        </div>
        <p className="muted">{dirty ? 'You have changes that are not saved yet.' : 'Each area has its own limits. Saved areas can\'t be renamed.'}</p>
      </form>
      {dialog}
    </>
  )
}
