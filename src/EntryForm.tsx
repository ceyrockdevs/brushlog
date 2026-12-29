import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  BRUSHES_PER_SET, brushKey, brushName, brushStates, SETS, statusOf, toLocalInput,
  type Config, type Inspection, type Profile, type Reading,
} from './model'
import StatusTag from './StatusTag'
import type { Store } from './store'

interface Row { length: string; current: string; temperature: string; replaced: boolean; newLength: string }
interface Draft { id: string; area: string; when: string; rows: Record<string, Row> }

const EMPTY: Row = { length: '', current: '', temperature: '', replaced: false, newLength: '' }
const newDraft = (area: string): Draft => ({ id: crypto.randomUUID(), area, when: toLocalInput(Date.now()), rows: {} })
const num = (s: string) => (s.trim() === '' ? null : Number(s))

interface Props { store: Store; profile: Profile; config: Config; inspections: Inspection[] }

export default function EntryForm({ store, profile, config, inspections }: Props) {
  // The draft survives a refresh or a lost connection until it is saved.
  const key = `brushlog-draft-${profile.uid}`
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      const d = JSON.parse(localStorage.getItem(key) ?? '') as Draft
      if (config.areas.some((a) => a.name === d.area)) return d
    } catch { /* no draft */ }
    return newDraft(config.areas[0].name)
  })
  const limits = config.areas.find((a) => a.name === draft.area) ?? config.areas[0]
  const [message, setMessage] = useState<{ ok: boolean; text: string }>()
  const [busy, setBusy] = useState(false)
  useEffect(() => localStorage.setItem(key, JSON.stringify(draft)), [key, draft])

  const previous = useMemo(
    () => new Map(brushStates(inspections.filter((i) => i.area === draft.area), limits).map((b) => [brushKey(b.set, b.no), b.length])),
    [inspections, draft.area, limits],
  )
  const filled = Object.values(draft.rows).filter((r) => r.length !== '').length
  const total = SETS.length * BRUSHES_PER_SET

  const update = (k: string, patch: Partial<Row>) => {
    setMessage(undefined)
    setDraft((d) => ({ ...d, rows: { ...d.rows, [k]: { ...EMPTY, ...d.rows[k], ...patch } } }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const measuredAt = new Date(draft.when).getTime()
    if (measuredAt > Date.now() + 5 * 60_000) return setMessage({ ok: false, text: 'The date and time are in the future.' })
    const readings: Reading[] = SETS.flatMap((set) => Array.from({ length: BRUSHES_PER_SET }, (_, i) => {
      const r = draft.rows[brushKey(set, i + 1)] ?? EMPTY
      return {
        set, no: i + 1, current: num(r.current), temperature: num(r.temperature),
        length: Number(r.length), newLength: r.replaced ? num(r.newLength) : null,
      }
    }))
    const longer = readings.filter((r) => r.length > (previous.get(brushKey(r.set, r.no)) ?? Infinity))
    if (longer.length && !confirm(
      `Longer than last time without a recorded replacement: ${longer.map((r) => brushName(r.set, r.no)).join(', ')}.\n\nSave anyway?`)) return

    setBusy(true)
    try {
      await store.saveInspection({
        id: draft.id, area: draft.area, measuredAt, createdBy: profile.uid, createdByName: profile.name, readings,
      })
      setDraft(newDraft(draft.area))
      setMessage({ ok: true, text: 'Inspection saved.' })
      scrollTo({ top: 0 })
    } catch (err) {
      setMessage({ ok: false, text: `Not saved. Your entries are kept on this device, so try again. (${(err as Error).message})` })
    }
    setBusy(false)
  }

  return (
    <form onSubmit={submit}>
      <h1>New inspection</h1>
      {message?.ok && <p className="success" role="status">✓ {message.text}</p>}
      <div className="row filters">
        <label>Area
          <select value={draft.area} onChange={(e) => setDraft({ ...draft, area: e.target.value })}>
            {config.areas.map((a) => <option key={a.name}>{a.name}</option>)}
          </select>
        </label>
        <label>Date and time
          <input type="datetime-local" required value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })} />
        </label>
      </div>
      {SETS.map((set) => (
        <section className="card" key={set}>
          <h2>Set 0{set}</h2>
          <div className="entry head" aria-hidden="true">
            <span>No.</span><span>Length (mm)</span><span>Current (A)</span><span>Temp (°C)</span><span>Replaced</span>
          </div>
          {Array.from({ length: BRUSHES_PER_SET }, (_, i) => {
            const no = i + 1
            const k = brushKey(set, no)
            const r = draft.rows[k] ?? EMPTY
            const last = previous.get(k)
            const status = r.length === '' ? null : statusOf(Number(r.length), limits)
            const field = (name: 'length' | 'current' | 'temperature' | 'newLength', label: string, extra: object) => (
              <input type="number" inputMode="decimal" step="any" aria-label={`${brushName(set, no)} ${label}`}
                value={r[name]} onChange={(e) => update(k, { [name]: e.target.value })} {...extra} />
            )
            return (
              <div className="entry" key={no}>
                <span className="no">{no}</span>
                {field('length', 'length in mm', { required: true, min: 0, max: 100, placeholder: last === undefined ? 'mm' : `last ${last}` })}
                {field('current', 'current in amps', { placeholder: 'A' })}
                {field('temperature', 'temperature in °C', { placeholder: '°C' })}
                <label className="check">
                  <input type="checkbox" checked={r.replaced} aria-label={`${brushName(set, no)} replaced`}
                    onChange={(e) => update(k, { replaced: e.target.checked })} />
                </label>
                {(r.replaced || (status && status !== 'ok')) && (
                  <div className="extra">
                    {status && status !== 'ok' && <StatusTag status={status} />}
                    {r.replaced && <label>New length (mm){field('newLength', 'new length in mm', { required: true, min: 0.1, max: 100 })}</label>}
                  </div>
                )}
              </div>
            )
          })}
        </section>
      ))}
      <div className="savebar">
        {message && !message.ok && <p className="error" role="alert">{message.text}</p>}
        <span>{filled} of {total} lengths entered</span>
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save inspection'}</button>
      </div>
    </form>
  )
}
