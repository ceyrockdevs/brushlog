import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ALL_BRUSHES, checkRows, EMPTY, parseNumber, rowProblem, type Row } from './entry'
import {
  BRUSHES_PER_SET, brushKey, brushName, brushStates, DEFAULT_LIMITS, fitted, SETS, statusOf,
  type Config, type Inspection, type Profile, type Reading,
} from './model'
import StatusTag from './StatusTag'
import type { Store } from './store'
import { NumberInput, useConfirm } from './ui'

interface Draft { id: string; area: string; rows: Record<string, Row> }

const hasValues = (d: Draft) => Object.values(d.rows).some((r) => r.length || r.current || r.temperature || r.newLength || r.replaced)
const fullDate = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const EXTRA_KEY = 'brushlog-extra'

interface Props { store: Store; profile: Profile; config: Config; inspections: Inspection[] }

export default function EntryForm({ store, profile, config, inspections }: Props) {
  const key = `brushlog-draft-${profile.uid}`
  // With several areas nothing is preselected, so readings cannot land in the wrong one by accident.
  const newDraft = (area = config.areas.length === 1 ? config.areas[0].name : ''): Draft =>
    ({ id: crypto.randomUUID(), area, rows: {} })

  // The draft survives a refresh or a lost connection until it is saved.
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      const d = JSON.parse(localStorage.getItem(key) ?? '') as Draft
      if (hasValues(d)) return d
    } catch { /* no draft */ }
    return newDraft()
  })
  const [resumed, setResumed] = useState(() => hasValues(draft))
  const [extra, setExtra] = useState(() => localStorage.getItem(EXTRA_KEY) === '1')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<Inspection>()
  const [ask, dialog] = useConfirm()
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => localStorage.setItem(key, JSON.stringify(draft)), [key, draft])

  const area = config.areas.find((a) => a.name === draft.area)
  const limits = area ?? DEFAULT_LIMITS
  const previous = useMemo(
    () => new Map(brushStates(inspections.filter((i) => i.area === draft.area), limits).map((b) => [brushKey(b.set, b.no), b.length])),
    [inspections, draft.area, limits],
  )
  const { problems, warnings, readings } = checkRows(draft.rows, previous)
  const total = ALL_BRUSHES.length
  const done = total - problems.length

  const change = (patch: Partial<Draft>) => { setError(''); setDraft((d) => ({ ...d, ...patch })) }
  const update = (k: string, patch: Partial<Row>) => {
    setError('')
    setDraft((d) => ({ ...d, rows: { ...d.rows, [k]: { ...EMPTY, ...d.rows[k], ...patch } } }))
  }

  const focusField = (id: string) => {
    const el = document.getElementById(id)
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: 'center' })
  }
  const goToProblem = () => {
    const p = problems[0]
    const blank = p.field === 'length' && !draft.rows[p.key]?.length
    if (!blank) {
      const b = ALL_BRUSHES.find((x) => x.key === p.key)!
      setError(`${brushName(b.set, b.no)}: ${p.text}.`)
    }
    focusField(`${p.key}-${p.field}`)
  }

  // The keypad's Next/Enter key moves to the next box instead of sending the form.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    const boxes = [...form.current!.querySelectorAll<HTMLInputElement>('.brush input')]
    const next = boxes[boxes.indexOf(e.target) + 1]
    if (next) focusField(next.id)
    else e.target.blur()
  }

  const startOver = async () => {
    if (!await ask({ title: 'Clear this inspection?', body: 'All the readings you typed will be removed.', action: 'Clear', cancel: 'Keep', danger: true })) return
    setDraft(newDraft())
    setResumed(false)
    setError('')
    scrollTo(0, 0)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!area) return
    if (problems.length) return goToProblem()

    const ok = await ask({
      title: warnings.length ? 'Please check these readings' : 'Save this inspection?',
      action: warnings.length ? 'They are correct, save' : 'Save',
      cancel: 'Go back',
      body: (
        <>
          <p><strong>{area.name}</strong> · <Clock /></p>
          {warnings.length > 0 && <ul className="warnings">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          <Summary readings={readings} limits={area} />
        </>
      ),
    })
    if (!ok) return

    const inspection: Inspection = { id: draft.id, area: area.name, measuredAt: Date.now(), createdBy: profile.uid, createdByName: profile.name, readings }
    setBusy(true)
    setError('')
    try {
      await store.saveInspection(inspection)
      setSaved(inspection)
      setDraft(newDraft())
      setResumed(false)
      scrollTo(0, 0)
    } catch (err) {
      const code = (err as { code?: string }).code
      setError(code === 'permission-denied'
        ? 'Not saved: your account is not allowed to save. Ask your engineer to check your role.'
        : 'Not saved. Check your connection and tap save again. Your readings are kept on this phone.')
    }
    setBusy(false)
  }

  if (saved) return (
    <section className="card saved" role="status">
      <div className="tick" aria-hidden="true">✓</div>
      <h1>Inspection saved</h1>
      <p><strong>{saved.area}</strong> · {fullDate(saved.measuredAt)}</p>
      <Summary readings={saved.readings} limits={config.areas.find((a) => a.name === saved.area) ?? limits} />
      <button className="primary wide" onClick={() => { setDraft(newDraft()); setSaved(undefined); scrollTo(0, 0) }}>Start another inspection</button>
    </section>
  )

  // The area comes first; the form opens once it is chosen.
  if (!area) return (
    <section className="area-choice">
      <h1>Which area are you checking?</h1>
      {hasValues(draft) && <p>The readings you typed are kept.</p>}
      {config.areas.map((a) => (
        <button type="button" key={a.name} onClick={() => { change({ area: a.name }); scrollTo(0, 0) }}>{a.name}<span aria-hidden="true">›</span></button>
      ))}
    </section>
  )

  return (
    <form ref={form} className="entry-form" onSubmit={submit} onKeyDown={onKeyDown} noValidate>
      <h1>{area.name} inspection</h1>
      {resumed && (
        <div className="card notice">
          <p>Your unfinished inspection is still here. The date and time will be when you save it.</p>
          <button type="button" onClick={startOver}>Clear and start again</button>
        </div>
      )}
      <section className="card stack">
        <div className="row between area-picked">
          <div className="field">Area<strong className="clock">{area.name}</strong></div>
          {config.areas.length > 1 && <button type="button" onClick={() => { change({ area: '' }); scrollTo(0, 0) }}>Change area</button>}
        </div>
        <div className="field">Date and time (automatic)<strong className="clock"><Clock /></strong></div>
        <label className="switch">
          <input type="checkbox" checked={extra} onChange={(e) => { setExtra(e.target.checked); localStorage.setItem(EXTRA_KEY, e.target.checked ? '1' : '0') }} />
          Also enter current and temperature
        </label>
      </section>

      {SETS.map((set) => {
        const left = problems.filter((p) => p.key.startsWith(`${set}-`)).length
        return (
          <section className="card brushes" key={set}>
            <h2 className="set-title">Set 0{set}<span className="muted">{left ? `${BRUSHES_PER_SET - left} of ${BRUSHES_PER_SET}` : '✓ Complete'}</span></h2>
            {ALL_BRUSHES.filter((b) => b.set === set).map(({ no, key: k }) => {
              const r = draft.rows[k] ?? EMPTY
              const last = previous.get(k)
              const mm = parseNumber(r.length)
              const status = mm !== null && mm > 0 ? statusOf(mm, limits) : 'ok'
              const problem = rowProblem(k, r)
              const bad = (f: string) => problem?.field === f && r[f as 'length'] !== '' ? true : undefined
              const name = brushName(set, no)
              const box = (f: 'length' | 'current' | 'temperature' | 'newLength', label: string, unit: string) => (
                <span className="unit">
                  <NumberInput id={`${k}-${f}`} aria-label={`${name} ${label}`} aria-invalid={bad(f)} enterKeyHint="next"
                    value={r[f]} onValue={(v) => update(k, { [f]: v })} />
                  <span aria-hidden="true">{unit}</span>
                </span>
              )
              return (
                <div className="brush" key={k}>
                  <div className="brush-name">
                    <strong>{no}</strong>
                    {status !== 'ok' ? <StatusTag status={status} /> : last !== undefined && <span className="muted">Last {last}</span>}
                  </div>
                  {box('length', 'length', 'mm')}
                  <button type="button" className="toggle" aria-pressed={r.replaced} aria-label={`${name} replaced`} onClick={() => update(k, { replaced: !r.replaced })}>
                    {r.replaced ? '✓ Replaced' : 'Replaced?'}
                  </button>
                  {r.replaced && <div className="brush-more"><span>New brush length</span>{box('newLength', 'new brush length', 'mm')}</div>}
                  {(extra || r.current || r.temperature) && (
                    <div className="brush-more two">{box('current', 'current', 'A')}{box('temperature', 'temperature', '°C')}</div>
                  )}
                  {bad(problem?.field ?? '') && <p className="field-error">{problem!.text}</p>}
                </div>
              )
            })}
          </section>
        )
      })}

      {!resumed && hasValues(draft) && <button type="button" className="wide" onClick={startOver}>Clear and start again</button>}

      <div className="savebar">
        {error && <p className="error" role="alert">{error}</p>}
        <div className="savebar-row">
          <div className="progress">
            <span>{done} of {total} done</span>
            <progress max={total} value={done} aria-label="Brushes completed" />
          </div>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : problems.length ? 'Next empty' : 'Review and save'}
          </button>
        </div>
      </div>
      {dialog}
    </form>
  )
}

/** Shows the time now and keeps ticking. */
function Clock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return <time>{new Date(now).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' })}</time>
}

function Summary({ readings, limits }: { readings: Reading[]; limits: { replaceMm: number; warnMm: number } }) {
  const replaced = readings.filter((r) => r.newLength !== null)
  const low = readings.filter((r) => statusOf(fitted(r), limits) !== 'ok')
  return (
    <ul className="summary">
      {replaced.map((r) => <li key={`r${brushKey(r.set, r.no)}`}>{brushName(r.set, r.no)} replaced: {r.length} → {r.newLength} mm</li>)}
      {low.map((r) => <li key={brushKey(r.set, r.no)}><StatusTag status={statusOf(fitted(r), limits)} /> {brushName(r.set, r.no)}: {fitted(r)} mm</li>)}
      {!low.length && <li>✓ All brushes are above the limits</li>}
    </ul>
  )
}
