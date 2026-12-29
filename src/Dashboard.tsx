import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  brushHistory, brushKey, brushName, brushStates, DAY, fitted, MARK, SETS, subtitleOf,
  type Area, type BrushState, type Config, type Inspection, type Status,
} from './model'
import StatusTag from './StatusTag'
import { Chips, Icon, type IconName } from './ui'

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const tick = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
const RANGES = [{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: '1 year' }]
const STATUS_TEXT = { ok: 'good', warn: 'low', replace: 'replace' }
const COUNTS: { status: Status; label: string; icon: IconName }[] = [
  { status: 'replace', label: 'Replace', icon: 'cross' },
  { status: 'warn', label: 'Low', icon: 'alert' },
  { status: 'ok', label: 'Good', icon: 'check' },
]
const perWeek = (perDay: number | null) => (perDay === null ? '–' : `${(perDay * 7).toFixed(2)} mm`)
const due = (b: BrushState) => (b.status === 'replace' ? 'Now' : b.dueAt === null ? '–' : day(b.dueAt))
const mean = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : null)

/** One area with everything the dashboard works out from its inspections. */
interface AreaData { area: Area; past: Inspection[]; states: BrushState[] }

/** Ticks every 5 mm, always including the replace limits. */
function scaleFor(values: (number | null)[], limits: number[]) {
  const mm = [...values.filter((v) => v !== null), ...limits]
  const low = Math.floor((Math.min(...mm) - 1) / 5) * 5
  const high = Math.ceil((Math.max(...mm) + 1) / 5) * 5
  return Array.from({ length: (high - low) / 5 + 1 }, (_, i) => low + i * 5)
}

type Point = { at: number } & Record<string, number | null>
function LengthChart({ data, ticks, limit, lines }: {
  data: Point[]; ticks: number[]; limit: number; lines: { key: string; name: string; color: string }[]
}) {
  if (!data.length) return <p className="empty">No inspections in this period</p>
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        <XAxis dataKey="at" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={tick} stroke="var(--muted)" tickLine={false} minTickGap={30} />
        <YAxis width={36} domain={[ticks[0], ticks[ticks.length - 1]]} ticks={ticks} stroke="var(--muted)" tickLine={false} axisLine={false} />
        <Tooltip labelFormatter={(v) => day(Number(v))} formatter={(v) => `${v} mm`}
          contentStyle={{ background: 'var(--surface)', border: '1px solid var(--grid)', color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} />
        <ReferenceLine y={limit} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4"
          label={{ value: `Replace at ${limit} mm`, position: 'insideBottomLeft', fill: 'var(--muted)', fontSize: 12 }} />
        {lines.length > 1 && <Legend formatter={(v) => <span style={{ color: 'var(--text)' }}>{v}</span>} />}
        {lines.map((l) => (
          <Line key={l.key} dataKey={l.key} name={l.name} stroke={l.color} strokeWidth={2} type="linear" isAnimationActive={false}
            dot={{ r: 4, fill: l.color, stroke: 'var(--surface)', strokeWidth: 2 }} activeDot={{ r: 6 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}

export default function Dashboard({ config, inspections, name }: { config: Config; inspections: Inspection[]; name: string }) {
  const [range, setRange] = useState('90')
  const [open, setOpen] = useState<{ area: string; key: string }>()

  const all = useMemo<AreaData[]>(() => config.areas.map((area) => {
    const past = inspections.filter((i) => i.area === area.name).sort((a, b) => a.measuredAt - b.measuredAt)
    return { area, past, states: brushStates(past, area) }
  }), [config, inspections])

  const since = Date.now() - Number(range) * DAY
  const alerts = all.flatMap(({ area, states }) => states.filter((b) => b.status !== 'ok').map((b) => ({ area, b })))
    .sort((x, y) => Number(y.b.status === 'replace') - Number(x.b.status === 'replace') || x.b.length - y.b.length)
  const checked = all.filter((a) => a.past.length)

  const trends = all.map(({ area, past }) => ({
    area,
    data: past.filter((i) => i.measuredAt >= since).map((i): Point => {
      const avg = (set: number) => {
        const m = mean(i.readings.filter((r) => r.set === set).map(fitted))
        return m === null ? null : +m.toFixed(1)
      }
      return { at: i.measuredAt, set1: avg(1), set2: avg(2) }
    }),
  }))
  // One scale for every area, so the charts can be compared by eye.
  const ticks = scaleFor(trends.flatMap((t) => t.data.flatMap((p) => [p.set1, p.set2])), checked.map((a) => a.area.replaceMm))

  const opened = open && all.find((a) => a.area.name === open.area)
  const show = (area: Area, b: BrushState) => setOpen({ area: area.name, key: brushKey(b.set, b.no) })

  return (
    <>
      <div className="hero">
        <h1>Hello, {name}</h1>
        <a className="cta" href="#new"><Icon name="plus" />Start inspection</a>
      </div>

      <div className="grid2">
        {all.map((a) => <Overview key={a.area.name} {...a} since={since} />)}
      </div>

      {checked.length > 0 && (
        <>
          <section className="card">
            <h2>{alerts.length ? `${alerts.length} ${alerts.length === 1 ? 'brush needs' : 'brushes need'} attention` : 'All brushes are above the limits'}</h2>
            <ul className="alerts">
              {alerts.map(({ area, b }) => (
                <li key={`${area.name}-${brushKey(b.set, b.no)}`}>
                  <button onClick={() => show(area, b)}>
                    <StatusTag status={b.status} /><span><b className="area-tag">{area.name}</b> <strong>{brushName(b.set, b.no)}</strong></span><span>{b.length} mm</span><Icon name="right" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {all.length > 1 && <Compare all={all} />}

          <h2 className="section">Average length over time</h2>
          <Chips label="Period" value={range} onChange={setRange} options={RANGES} />
          <div className="grid2">
            {trends.map(({ area, data }) => (
              <section className="card" key={area.name}>
                <h2><b className="area-tag">{area.name}</b> <span className="muted">average mm by set</span></h2>
                <LengthChart data={data} ticks={ticks} limit={area.replaceMm} lines={[
                  { key: 'set1', name: 'Set 01', color: 'var(--series-1)' },
                  { key: 'set2', name: 'Set 02', color: 'var(--series-2)' },
                ]} />
              </section>
            ))}
          </div>

          <h2 className="section">Every brush</h2>
          <p className="muted">Length in mm. Tap a brush to see its wear and chart.</p>
          <div className="grid2">
            {all.map(({ area, states }) => (
              <section className="card" key={area.name}>
                <h2><b className="area-tag">{area.name}</b> {subtitleOf(area)}</h2>
                {!states.length && <p className="empty">No inspections yet. Brushes appear here after the first one.</p>}
                {states.length > 0 && SETS.map((set) => (
                  <div key={set}>
                    <h3 className="set-name">Set 0{set}</h3>
                    <div className="tiles">
                      {states.filter((b) => b.set === set).map((b) => (
                        <button key={b.no} className={`tile ${b.status}`} onClick={() => show(area, b)}
                          aria-label={`${area.name} ${brushName(b.set, b.no)}, ${b.length} mm, ${STATUS_TEXT[b.status]}`}>
                          <span>No. {b.no}</span><strong>{b.length}</strong><span className="mark">{MARK[b.status]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <p className="muted key"><span>✕ Replace: {area.replaceMm} mm or less</span><span>▲ Low: {area.warnMm} mm or less</span></p>
              </section>
            ))}
          </div>

          <details className="card">
            <summary><strong>All brushes as a table</strong></summary>
            <div className="grid2">
              {checked.flatMap(({ area, states }) => SETS.map((set) => (
                <table key={`${area.name}-${set}`}>
                  <caption>{area.name}, Set 0{set}</caption>
                  <thead><tr><th>No.</th><th>mm</th><th>Status</th><th>Wear / week</th><th>Limit date</th></tr></thead>
                  <tbody>
                    {states.filter((b) => b.set === set).map((b) => (
                      <tr key={b.no}><td>{b.no}</td><td>{b.length}</td><td><StatusTag status={b.status} /></td><td>{perWeek(b.wearPerDay)}</td><td>{due(b)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )))}
            </div>
          </details>
          <p className="muted">Limit dates are estimates. They assume each brush keeps wearing at its average rate since it was fitted.</p>
        </>
      )}
      {open && opened && (
        <BrushDialog {...opened} selected={open.key} range={range} onRange={setRange}
          onSelect={(key) => setOpen({ area: open.area, key })} onClose={() => setOpen(undefined)} />
      )}
    </>
  )
}

type Measure = 'length' | 'wear'
/** Areas side by side, one chart per set. Bars start at zero and share one scale. */
function Compare({ all }: { all: AreaData[] }) {
  const [measure, setMeasure] = useState<Measure>('length')
  const digits = measure === 'length' ? 1 : 2
  const sets = SETS.map((set) => ({
    set,
    bars: all.map(({ area, states }) => {
      const m = mean(states.filter((b) => b.set === set).flatMap((b) => {
        if (measure === 'length') return [b.length]
        return b.wearPerDay === null ? [] : [b.wearPerDay * 7]
      }))
      return { name: area.name, value: m === null ? null : +m.toFixed(digits) }
    }),
  }))
  const top = Math.max(...sets.flatMap((s) => s.bars.map((b) => b.value ?? 0))) || 1
  const difference = (bars: { name: string; value: number | null }[]) => {
    const missing = bars.filter((b) => b.value === null).map((b) => b.name)
    const known = bars.flatMap((b) => (b.value === null ? [] : [{ name: b.name, value: b.value }])).sort((a, b) => b.value - a.value)
    if (known.length < 2) return `Not enough data for ${missing.join(' and ')} yet`
    const high = known[0]
    const low = known[known.length - 1]
    const gap = (high.value - low.value).toFixed(digits)
    if (Number(gap) === 0) return 'No difference'
    return measure === 'length' ? `${high.name} is ${gap} mm longer than ${low.name}` : `${high.name} wears ${gap} mm more per week than ${low.name}`
  }
  return (
    <>
      <h2 className="section">{all.map((a) => a.area.name).join(' and ')} compared</h2>
      <Chips label="Compare" value={measure} onChange={setMeasure} options={[{ value: 'length', label: 'Carbon length' }, { value: 'wear', label: 'Wear per week' }]} />
      <section className="card compare">
        {sets.map(({ set, bars }) => (
          <div key={set}>
            <h3 className="set-name">Set 0{set} <span className="muted">average mm</span></h3>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={bars} margin={{ top: 24, right: 0, bottom: 0, left: 0 }}>
                <XAxis dataKey="name" stroke="var(--muted)" tickLine={false} interval={0} tick={{ fill: 'var(--text)', fontWeight: 700 }} />
                <YAxis hide domain={[0, top]} />
                <Tooltip cursor={{ fill: 'var(--page)' }} formatter={(v) => `${v} mm`}
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--grid)', color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} />
                <Bar dataKey="value" name={measure === 'length' ? 'Average length' : 'Average wear per week'} fill={`var(--series-${set})`} radius={[4, 4, 0, 0]} maxBarSize={64} isAnimationActive={false}>
                  <LabelList dataKey="value" position="top" fill="var(--text)" fontWeight={700} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <p className="difference">{difference(bars)}</p>
          </div>
        ))}
      </section>
    </>
  )
}

function Overview({ area, past, states, since }: AreaData & { since: number }) {
  const latest = past.at(-1)
  const length = mean(states.map((b) => b.length))
  const wear = mean(states.flatMap((b) => (b.wearPerDay === null ? [] : [b.wearPerDay])))
  const next = states.some((b) => b.status === 'replace') ? 'Now'
    : states.reduce<number | null>((min, b) => (b.dueAt !== null && (min === null || b.dueAt < min) ? b.dueAt : min), null)
  const replaced = past.filter((i) => i.measuredAt >= since).flatMap((i) => i.readings).filter((r) => r.newLength !== null).length
  return (
    <section className="card overview" aria-label={`${area.name} overview`}>
      <div className="overview-head">
        <strong className="area-badge">{area.name}</strong>
        <div>
          {subtitleOf(area) && <h2>{subtitleOf(area)}</h2>}
          <span className="muted">{latest ? `Last checked ${day(latest.measuredAt)} by ${latest.createdByName}` : 'No inspections in the last year'}</span>
        </div>
      </div>
      {!latest && <p className="empty">Results appear here after the first inspection</p>}
      {latest && (
        <>
          <div className="counts">
            {COUNTS.map((c) => (
              <div key={c.status} className={`count ${c.status}`}>
                <Icon name={c.icon} /><strong>{states.filter((b) => b.status === c.status).length}</strong><span>{c.label}</span>
              </div>
            ))}
          </div>
          <dl className="facts">
            <div><dt>Average length</dt><dd>{length === null ? '–' : `${length.toFixed(1)} mm`}</dd></div>
            <div><dt>Average wear per week</dt><dd>{perWeek(wear)}</dd></div>
            <div><dt>Next brush due</dt><dd>{next === null ? '–' : next === 'Now' ? 'Now' : day(next as number)}</dd></div>
            <div><dt>Replaced in {Math.round((Date.now() - since) / DAY)} days</dt><dd>{replaced}</dd></div>
          </dl>
        </>
      )}
    </section>
  )
}

function BrushDialog({ area, past, states, selected, range, onRange, onSelect, onClose }: AreaData & {
  selected: string; range: string; onRange: (r: string) => void; onSelect: (key: string) => void; onClose: () => void
}) {
  const index = states.findIndex((b) => brushKey(b.set, b.no) === selected)
  const b = states[index]
  if (!b) return null
  const since = Date.now() - Number(range) * DAY
  // A replacement draws both the old and the new length, so the jump is visible.
  const data = brushHistory(past.filter((i) => i.measuredAt >= since), b.set, b.no).flatMap(({ at, reading: r }): Point[] =>
    r.newLength === null ? [{ at, mm: r.length }] : [{ at, mm: r.length }, { at: at + 1, mm: r.newLength }])
  const go = (by: number) => { const n = states[index + by]; if (n) onSelect(brushKey(n.set, n.no)) }
  return (
    <dialog aria-labelledby="brush-title" ref={(el) => { if (el && !el.open) el.showModal() }} onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="row between nowrap">
        <button aria-label="Previous brush" disabled={index === 0} onClick={() => go(-1)}><Icon name="left" /></button>
        <h2 id="brush-title"><b className="area-tag">{area.name}</b> {brushName(b.set, b.no)}</h2>
        <button aria-label="Next brush" disabled={index === states.length - 1} onClick={() => go(1)}><Icon name="right" /></button>
      </div>
      <div className="dialog-body">
        <dl className="facts">
          <div><dt>Length</dt><dd>{b.length} mm</dd></div>
          <div><dt>Status</dt><dd><StatusTag status={b.status} /></dd></div>
          <div><dt>Wear per week</dt><dd>{perWeek(b.wearPerDay)}</dd></div>
          <div><dt>Reaches limit</dt><dd>{due(b)}</dd></div>
          <div><dt>Current</dt><dd>{b.current === null ? '–' : `${b.current} A`}</dd></div>
          <div><dt>Temperature</dt><dd>{b.temperature === null ? '–' : `${b.temperature} °C`}</dd></div>
        </dl>
        <Chips label="Period" value={range} onChange={onRange} options={RANGES} />
        <LengthChart data={data} ticks={scaleFor(data.map((p) => p.mm), [area.replaceMm])} limit={area.replaceMm}
          lines={[{ key: 'mm', name: 'Length', color: 'var(--series-1)' }]} />
      </div>
      <button className="primary wide" onClick={onClose}>Close</button>
    </dialog>
  )
}
