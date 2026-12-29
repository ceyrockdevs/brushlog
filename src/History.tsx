import { useState } from 'react'
import { fitted, SETS, statusOf, toCsv, type Config, type Inspection } from './model'
import StatusTag from './StatusTag'
import type { Store } from './store'
import { Chips, Message, useConfirm } from './ui'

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
    try { await store.deleteInspection(i.id); setError('') } catch (e) { setError(`Not deleted: ${(e as Error).message}`) }
  }

  return (
    <>
      <h1>History</h1>
      {error && <Message ok={false} text={error} onClose={() => setError('')} />}
      {areas.length > 1 && <Chips label="Area" value={area} onChange={setArea} options={[{ value: '', label: 'All' }, ...areas.map((a) => ({ value: a, label: a }))]} />}
      <div className="row between">
        <span className="muted">{list.length} {list.length === 1 ? 'inspection' : 'inspections'} in the last year</span>
        <button onClick={download} disabled={!list.length}>Export to Excel</button>
      </div>
      {list.map((i) => {
        const limits = config.areas.find((a) => a.name === i.area)
        const replaced = i.readings.filter((r) => r.newLength !== null).length
        const low = limits ? i.readings.filter((r) => statusOf(fitted(r), limits) !== 'ok').length : 0
        return (
          <details className="card" key={i.id}>
            <summary>
              <span className="summary-main">
                <strong>{new Date(i.measuredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</strong>
                <span className="muted">{i.area} · {i.createdByName}</span>
                <span className="muted">{low ? `▲ ${low} low` : limits ? '✓ None low' : 'No limits set'}{replaced ? ` · ${replaced} replaced` : ''}</span>
              </span>
            </summary>
            <div className="grid2">
              {SETS.map((set) => (
                <table key={set}>
                  <caption>Set 0{set}</caption>
                  <thead><tr><th>No.</th><th>mm</th><th>Status</th><th>A</th><th>°C</th></tr></thead>
                  <tbody>
                    {i.readings.filter((r) => r.set === set).map((r) => (
                      <tr key={r.no}>
                        <td>{r.no}</td>
                        <td>{r.length}{r.newLength !== null && ` → ${r.newLength}`}</td>
                        <td>{limits ? <StatusTag status={statusOf(r.length, limits)} /> : '–'}</td>
                        <td>{r.current ?? '–'}</td>
                        <td>{r.temperature ?? '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
            <button className="danger wide" onClick={() => remove(i)}>Delete inspection</button>
          </details>
        )
      })}
      {dialog}
    </>
  )
}
