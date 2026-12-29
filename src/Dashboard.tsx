import { useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { brushHistory, brushKey, brushName, brushStates, DAY, fitted, SETS, type Config, type Inspection } from './model'
import StatusTag from './StatusTag'

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const tick = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const RANGES = [30, 90, 365]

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

  return (
    <>
      <h1>Dashboard</h1>
      <div className="row filters">
        <label>Area
          <select value={area} onChange={(e) => { setArea(e.target.value); setPicked(undefined) }}>
            {config.areas.map((a) => <option key={a.name}>{a.name}</option>)}
          </select>
        </label>
        <label>Chart period
          <select value={range} onChange={(e) => setRange(Number(e.target.value))}>
            {RANGES.map((r) => <option key={r} value={r}>Last {r} days</option>)}
          </select>
        </label>
      </div>
      {!latest || !selected ? <p className="card">No inspections for {area} in the last year.</p> : (
        <>
          <section className={`card ${alerts.length ? 'alert' : ''}`}>
            <h2>{alerts.length ? `${alerts.length} ${alerts.length === 1 ? 'brush needs' : 'brushes need'} attention` : 'All brushes are above the limits'}</h2>
            <p className="muted">Last inspection {day(latest.measuredAt)} by {latest.createdByName}. Replace at {limits.replaceMm} mm, low at {limits.warnMm} mm.</p>
            <ul className="alerts">
              {alerts.map((b) => (
                <li key={brushKey(b.set, b.no)}>
                  <StatusTag status={b.status} /> <strong>{brushName(b.set, b.no)}</strong> {b.length} mm
                </li>
              ))}
            </ul>
          </section>
          <div className="grid2">
            <section className="card">
              <h2>Average length by set (mm)</h2>
              {averages.length ? (
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={averages}>
                    {axes(averages.flatMap((a) => [a.set1, a.set2]))}
                    <Legend formatter={(v) => <span style={{ color: 'var(--text)' }}>{v}</span>} />
                    {line('set1', 'Set 01', 'var(--series-1)')}
                    {line('set2', 'Set 02', 'var(--series-2)')}
                  </LineChart>
                </ResponsiveContainer>
              ) : <p>No inspections in this period.</p>}
            </section>
            <section className="card">
              <div className="row between">
                <h2>{brushName(selected.set, selected.no)} length (mm)</h2>
                <select aria-label="Brush" value={brushKey(selected.set, selected.no)} onChange={(e) => setPicked(e.target.value)}>
                  {states.map((b) => <option key={brushKey(b.set, b.no)} value={brushKey(b.set, b.no)}>{brushName(b.set, b.no)}</option>)}
                </select>
              </div>
              {trend.length ? (
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={trend}>{axes(trend.map((t) => t.mm))}{line('mm', 'Length', 'var(--series-1)')}</LineChart>
                </ResponsiveContainer>
              ) : <p>No inspections in this period.</p>}
            </section>
          </div>
          <div className="grid2">
            {SETS.map((set) => (
              <section className="card scroll" key={set}>
                <h2>Set 0{set} now</h2>
                <table>
                  <thead><tr><th>No.</th><th>Length</th><th>Status</th><th>Wear / week</th><th>Est. limit date</th><th>Current</th><th>Temp</th></tr></thead>
                  <tbody>
                    {states.filter((b) => b.set === set).map((b) => (
                      <tr key={b.no}>
                        <td><button className="link" aria-label={`Show chart for ${brushName(b.set, b.no)}`} onClick={() => setPicked(brushKey(b.set, b.no))}>{b.no}</button></td>
                        <td>{b.length} mm</td>
                        <td><StatusTag status={b.status} /></td>
                        <td>{b.wearPerDay === null ? '–' : `${(b.wearPerDay * 7).toFixed(2)} mm`}</td>
                        <td>{b.status === 'replace' ? 'Now' : b.dueAt === null ? '–' : day(b.dueAt)}</td>
                        <td>{b.current === null ? '–' : `${b.current} A`}</td>
                        <td>{b.temperature === null ? '–' : `${b.temperature} °C`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            ))}
          </div>
          <p className="muted">Limit dates assume each brush keeps wearing at its average rate since it was fitted, using up to a year of inspections.</p>
        </>
      )}
    </>
  )
}
