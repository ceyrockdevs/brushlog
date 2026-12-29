import { useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { brushHistory, brushKey, brushName, brushStates, DAY, fitted, SETS, type BrushState, type Config, type Inspection } from './model'
import StatusTag from './StatusTag'
import { Chips } from './ui'

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const tick = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const RANGES = [{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: '1 year' }]
const MARGIN = { top: 8, right: 12, bottom: 0, left: 0 }
const MARK = { ok: '✓', warn: '▲', replace: '✕' }
const STATUS_TEXT = { ok: 'OK', warn: 'low', replace: 'replace' }
const wear = (b: BrushState) => (b.wearPerDay === null ? '–' : `${(b.wearPerDay * 7).toFixed(2)} mm`)
const due = (b: BrushState) => (b.status === 'replace' ? 'Now' : b.dueAt === null ? '–' : day(b.dueAt))

export default function Dashboard({ config, inspections }: { config: Config; inspections: Inspection[] }) {
  const [areaName, setArea] = useState(config.areas[0].name)
  const limits = config.areas.find((a) => a.name === areaName) ?? config.areas[0]
  const area = limits.name
  const [range, setRange] = useState(90)
  const [picked, setPicked] = useState<string>()

  const inArea = useMemo(() => inspections.filter((i) => i.area === area).sort((a, b) => a.measuredAt - b.measuredAt), [inspections, area])
  const states = useMemo(() => brushStates(inArea, limits), [inArea, limits])
  const shown = inArea.filter((i) => i.measuredAt >= Date.now() - range * DAY)
  const alerts = states.filter((b) => b.status !== 'ok').sort((a, b) => a.length - b.length)
  const latest = inArea.at(-1)

  const selected = states.find((b) => brushKey(b.set, b.no) === picked) ?? alerts[0] ?? states[0]
  const averages = shown.map((i) => {
    const avg = (set: number) => {
      const r = i.readings.filter((x) => x.set === set)
      return r.length ? +(r.reduce((s, x) => s + fitted(x), 0) / r.length).toFixed(1) : null
    }
    return { at: i.measuredAt, set1: avg(1), set2: avg(2) }
  })
  // A replacement draws both the old and the new length, so the jump is visible.
  const trend = selected ? brushHistory(shown, selected.set, selected.no).flatMap(({ at, reading: r }) =>
    r.newLength === null ? [{ at, mm: r.length }] : [{ at, mm: r.length }, { at: at + 1, mm: r.newLength }]) : []

  // Ticks every 5 mm, always including the replace limit.
  const axes = (values: (number | null)[]) => {
    const mm = [...values.filter((v) => v !== null), limits.replaceMm]
    const low = Math.floor((Math.min(...mm) - 1) / 5) * 5
    const high = Math.ceil((Math.max(...mm) + 1) / 5) * 5
    const ticks = Array.from({ length: (high - low) / 5 + 1 }, (_, i) => low + i * 5)
    return (
    <>
      <CartesianGrid stroke="var(--grid)" vertical={false} />
      <XAxis dataKey="at" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={tick} stroke="var(--muted)" tickLine={false} minTickGap={30} />
      <YAxis width={36} domain={[low, high]} ticks={ticks} allowDecimals={false} stroke="var(--muted)" tickLine={false} axisLine={false} />
      <Tooltip labelFormatter={(v) => day(Number(v))} formatter={(v) => `${v} mm`}
        contentStyle={{ background: 'var(--surface)', border: '1px solid var(--grid)', color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} />
      <ReferenceLine y={limits.replaceMm} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4"
        label={{ value: `Replace at ${limits.replaceMm} mm`, position: 'insideBottomLeft', fill: 'var(--muted)', fontSize: 12 }} />
    </>
    )
  }
  const line = (key: string, name: string, color: string) => (
    <Line dataKey={key} name={name} stroke={color} strokeWidth={2} type="linear" isAnimationActive={false}
      dot={{ r: 4, fill: color, stroke: 'var(--surface)', strokeWidth: 2 }} activeDot={{ r: 6 }} />
  )

  const pick = (b: { set: number; no: number }) => {
    setPicked(brushKey(b.set, b.no))
    document.getElementById('brush-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const period = <Chips label="Period" value={String(range)} onChange={(v) => setRange(Number(v))} options={RANGES} />
  const index = states.indexOf(selected)

  return (
    <>
      <h1>Dashboard</h1>
      {config.areas.length > 1 && <Chips label="Area" value={area} onChange={(v) => { setArea(v); setPicked(undefined) }} options={config.areas.map((a) => ({ value: a.name, label: a.name }))} />}
      {!latest || !selected ? <p className="card">No inspections for {area} in the last year.</p> : (
        <>
          <section className={`card ${alerts.length ? 'alert' : ''}`}>
            <h2>{alerts.length ? `${alerts.length} ${alerts.length === 1 ? 'brush needs' : 'brushes need'} attention` : '✓ All brushes are above the limits'}</h2>
            <p className="muted">{area}, last checked {day(latest.measuredAt)} by {latest.createdByName}</p>
            <ul className="alerts">
              {alerts.map((b) => (
                <li key={brushKey(b.set, b.no)}>
                  <button onClick={() => pick(b)}>
                    <StatusTag status={b.status} /><strong>{brushName(b.set, b.no)}</strong><span>{b.length} mm</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <div className="grid2">
            {SETS.map((set) => (
              <section className="card" key={set}>
                <h2>Set 0{set} <span className="muted">length in mm</span></h2>
                <div className="tiles">
                  {states.filter((b) => b.set === set).map((b) => (
                    <button key={b.no} className={`tile ${b.status}`} aria-pressed={b === selected}
                      aria-label={`${brushName(b.set, b.no)}, ${b.length} mm, ${STATUS_TEXT[b.status]}`} onClick={() => pick(b)}>
                      <span>No. {b.no}</span><strong>{b.length}</strong><span className="mark">{MARK[b.status]}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
          <p className="muted key"><span>✕ Replace: {limits.replaceMm} mm or less</span><span>▲ Low: {limits.warnMm} mm or less</span></p>

          <section className="card" id="brush-detail">
            <div className="row between nowrap">
              <button aria-label="Previous brush" disabled={index === 0} onClick={() => setPicked(brushKey(states[index - 1].set, states[index - 1].no))}>‹</button>
              <h2>{brushName(selected.set, selected.no)}</h2>
              <button aria-label="Next brush" disabled={index === states.length - 1} onClick={() => setPicked(brushKey(states[index + 1].set, states[index + 1].no))}>›</button>
            </div>
            <dl className="facts">
              <div><dt>Length</dt><dd>{selected.length} mm</dd></div>
              <div><dt>Status</dt><dd><StatusTag status={selected.status} /></dd></div>
              <div><dt>Wear per week</dt><dd>{wear(selected)}</dd></div>
              <div><dt>Reaches limit</dt><dd>{due(selected)}</dd></div>
              <div><dt>Current</dt><dd>{selected.current === null ? '–' : `${selected.current} A`}</dd></div>
              <div><dt>Temperature</dt><dd>{selected.temperature === null ? '–' : `${selected.temperature} °C`}</dd></div>
            </dl>
            {period}
            {trend.length ? (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={trend} margin={MARGIN}>{axes(trend.map((t) => t.mm))}{line('mm', 'Length', 'var(--series-1)')}</LineChart>
              </ResponsiveContainer>
            ) : <p>No inspections in this period.</p>}
          </section>

          <section className="card">
            <h2>Average length by set <span className="muted">mm</span></h2>
            {period}
            {averages.length ? (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={averages} margin={MARGIN}>
                  {axes(averages.flatMap((a) => [a.set1, a.set2]))}
                  <Legend formatter={(v) => <span style={{ color: 'var(--text)' }}>{v}</span>} />
                  {line('set1', 'Set 01', 'var(--series-1)')}
                  {line('set2', 'Set 02', 'var(--series-2)')}
                </LineChart>
              </ResponsiveContainer>
            ) : <p>No inspections in this period.</p>}
          </section>

          <details className="card">
            <summary><strong>All brushes as a table</strong></summary>
            <div className="grid2">
              {SETS.map((set) => (
                <table key={set}>
                  <caption>Set 0{set}</caption>
                  <thead><tr><th>No.</th><th>mm</th><th>Status</th><th>Wear / week</th><th>Limit date</th></tr></thead>
                  <tbody>
                    {states.filter((b) => b.set === set).map((b) => (
                      <tr key={b.no}><td>{b.no}</td><td>{b.length}</td><td><StatusTag status={b.status} /></td><td>{wear(b)}</td><td>{due(b)}</td></tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
          </details>
          <p className="muted">Limit dates are estimates. They assume each brush keeps wearing at its average rate since it was fitted.</p>
        </>
      )}
    </>
  )
}
