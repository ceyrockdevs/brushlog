import { useState } from 'react'
import { brushKey, brushName, fitted, MARK, SETS, statusOf, subtitleOf, toCsv, type Config, type Inspection, type Limits, type Status } from './model'
import type { Store } from './store'
import { AreaTabs, Icon, Message, useConfirm } from './ui'

/** How many replaced brushes a row names before "and … more". */
const SHOWN = 3
const STATUS_TEXT = { ok: 'good', warn: 'low', replace: 'replace' }

export default function History({ store, config, inspections }: { store: Store; config: Config; inspections: Inspection[] }) {
  const [area, setArea] = useState('')
  const [ask, dialog] = useConfirm()
  const [error, setError] = useState('')
  // Includes areas since removed from Settings, so their records stay reachable.
  const areas = [...new Set([...config.areas.map((a) => a.name), ...inspections.map((i) => i.area)])]
  const list = inspections.filter((i) => !area || i.area === area).sort((a, b) => b.measuredAt - a.measuredAt)

  const download = () => {
    // The BOM makes Excel read the file as UTF-8.
    const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(list)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `brushlog-${area || 'all'}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const remove = async (i: Inspection) => {
    if (!await ask({
      title: 'Delete this inspection?', action: 'Delete', cancel: 'Keep', danger: true,
      body: `${i.area}, ${new Date(i.measuredAt).toLocaleString()}. This cannot be undone.`,
    })) return
    try { await store.deleteInspection(i); setError('') } catch (e) { setError(`Not deleted: ${(e as Error).message}`) }
  }

  // Newest first, under one heading per month.
  const months: { title: string; items: Inspection[] }[] = []
  for (const i of list) {
    const title = new Date(i.measuredAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    if (months.at(-1)?.title !== title) months.push({ title, items: [] })
    months[months.length - 1].items.push(i)
  }

  return (
    <>
      <div className="row between nowrap">
        <h1 className="flush">History</h1>
        <button className="with-icon" onClick={download} disabled={!list.length}><Icon name="download" />Export to Excel</button>
      </div>
      {error && <Message ok={false} text={error} onClose={() => setError('')} />}
      {areas.length > 1 && <AreaTabs value={area} onChange={setArea} options={[{ value: '', label: 'All' }, ...areas.map((a) => {
        const known = config.areas.find((x) => x.name === a)
        return { value: a, label: a, sub: known && subtitleOf(known) }
      })]} />}
      {!list.length && <p className="card muted">No inspections in the last year.</p>}
      {months.map((m) => (
        <section key={m.title}>
          <div className="month"><h2>{m.title}</h2><span className="muted">{m.items.length} {m.items.length === 1 ? 'inspection' : 'inspections'}</span></div>
          <div className="card log">
            {m.items.map((i) => <Entry key={i.id} inspection={i} limits={config.areas.find((a) => a.name === i.area)} onDelete={() => remove(i)} />)}
          </div>
        </section>
      ))}
      {dialog}
    </>
  )
}

/** One inspection: a row with its result, opening to every brush. */
function Entry({ inspection: i, limits, onDelete }: { inspection: Inspection; limits?: Limits; onDelete: () => void }) {
  const [open, setOpen] = useState(false)
  const at = new Date(i.measuredAt)
  const count = (s: Status) => (limits ? i.readings.filter((r) => statusOf(fitted(r), limits) === s).length : 0)
  const replace = count('replace')
  const low = count('warn')
  const changed = i.readings.filter((r) => r.newLength !== null)
  const names = changed.slice(0, SHOWN).map((r) => brushName(r.set, r.no)).join(', ')
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <strong className="area-badge">{i.area}</strong>
        <span className="summary-main">
          <strong>{at.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, {at.toLocaleTimeString(undefined, { timeStyle: 'short' })}</strong>
          <span className="muted">{i.createdByName}</span>
          <span className="results">
            {replace > 0 && <span className="tag replace">{MARK.replace} {replace} to replace</span>}
            {low > 0 && <span className="tag warn">{MARK.warn} {low} low</span>}
            {limits && !replace && !low && <span className="tag">{MARK.ok} All good</span>}
            {!limits && <span className="tag neutral">No limits set</span>}
          </span>
          {changed.length > 0 && (
            <span className="replaced"><Icon name="swap" /><span><b>Replaced:</b> {names}{changed.length > SHOWN && ` and ${changed.length - SHOWN} more`}</span></span>
          )}
        </span>
      </summary>
      {open && (
        <div className="log-body">
          {changed.length > 0 && (
            <div className="replaced-list">
              <h3><Icon name="swap" />{changed.length} {changed.length === 1 ? 'brush' : 'brushes'} replaced</h3>
              <ul>
                {changed.map((r) => (
                  <li key={brushKey(r.set, r.no)}><strong>{brushName(r.set, r.no)}</strong><span>{r.length} mm → <b>{r.newLength} mm</b></span></li>
                ))}
              </ul>
            </div>
          )}
          <p className="muted">Carbon length in mm after the inspection</p>
          <div className="grid2">
            {SETS.map((set) => (
              <div key={set}>
                <h3 className="set-name">Set 0{set}</h3>
                <ul className="tiles">
                  {i.readings.filter((r) => r.set === set).map((r) => {
                    const status = limits && statusOf(fitted(r), limits)
                    return (
                      <li key={r.no} className={`tile ${status ?? ''} ${r.newLength === null ? '' : 'new'}`}>
                        <span>No. {r.no}</span>
                        <strong>{fitted(r)}</strong>
                        {status && <span className="mark" role="img" aria-label={STATUS_TEXT[status]}>{MARK[status]}</span>}
                        {r.newLength !== null && <span className="was">New, was {r.length}</span>}
                        {r.current !== null && <span>{r.current} A</span>}
                        {r.temperature !== null && <span>{r.temperature} °C</span>}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
          <button className="quiet" onClick={onDelete}><Icon name="trash" />Delete inspection</button>
        </div>
      )}
    </details>
  )
}
