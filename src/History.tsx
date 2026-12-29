import { useState } from 'react'
import { fitted, SETS, statusOf, toCsv, type Config, type Inspection } from './model'
import StatusTag from './StatusTag'
import type { Store } from './store'

export default function History({ store, config, inspections }: { store: Store; config: Config; inspections: Inspection[] }) {
  const [area, setArea] = useState('')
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
    if (!confirm(`Permanently delete the ${i.area} inspection from ${new Date(i.measuredAt).toLocaleString()}? This cannot be undone.`)) return
    try { await store.deleteInspection(i.id); setError('') } catch (e) { setError(`Not deleted: ${(e as Error).message}`) }
  }

  return (
    <>
      <h1>History</h1>
      <div className="row filters">
        <label>Area
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">All areas</option>
            {areas.map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
        <button onClick={download} disabled={!list.length}>Export for Excel (CSV)</button>
      </div>
      <p className="muted">{list.length} inspections in the last year</p>
      {error && <p className="error" role="alert">{error}</p>}
      {list.map((i) => {
        const replaced = i.readings.filter((r) => r.newLength !== null).length
        const limits = config.areas.find((a) => a.name === i.area)
        const low = limits && i.readings.filter((r) => statusOf(fitted(r), limits) !== 'ok').length
        return (
          <details className="card" key={i.id}>
            <summary><strong>{new Date(i.measuredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</strong> · {i.area} · {i.createdByName} · {low === undefined ? '' : `${low} low · `} {replaced} replaced</summary>
            <div className="grid2">
              {SETS.map((set) => (
                <div className="scroll" key={set}>
                  <table>
                    <caption>Set 0{set}</caption>
                    <thead><tr><th>No.</th><th>Length</th><th>Status</th><th>New</th><th>Current</th><th>Temp</th></tr></thead>
                    <tbody>
                      {i.readings.filter((r) => r.set === set).map((r) => (
                        <tr key={r.no}>
                          <td>{r.no}</td><td>{r.length} mm</td><td>{limits ? <StatusTag status={statusOf(r.length, limits)} /> : '–'}</td>
                          <td>{r.newLength === null ? '–' : `${r.newLength} mm`}</td>
                          <td>{r.current === null ? '–' : `${r.current} A`}</td>
                          <td>{r.temperature === null ? '–' : `${r.temperature} °C`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            <button className="danger" onClick={() => remove(i)}>Delete inspection</button>
          </details>
        )
      })}
    </>
  )
}
