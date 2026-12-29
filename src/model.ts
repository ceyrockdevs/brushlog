export const SETS = [1, 2] as const
export const BRUSHES_PER_SET = 14
export const DAY = 86_400_000

export type Role = 'pending' | 'technician' | 'engineer' | 'superintendent'
export const ROLES: Role[] = ['pending', 'technician', 'engineer', 'superintendent']
export const isManager = (r: Role) => r === 'engineer' || r === 'superintendent'

/** Only engineers see User roles and the Audit log. firestore.rules enforces the same. */
export const isEngineer = (r: Role) => r === 'engineer'

export interface Profile { uid: string; name: string; email: string; role: Role }

export interface Reading {
  set: number
  no: number
  current: number | null
  temperature: number | null
  /** Measured length in mm, before any replacement. */
  length: number
  /** Length of the new brush in mm, or null when it was not replaced. */
  newLength: number | null
}

export interface Inspection {
  id: string
  area: string
  measuredAt: number
  createdBy: string
  createdByName: string
  readings: Reading[]
}

export interface Limits { replaceMm: number; warnMm: number }
export interface Area extends Limits { name: string; subtitle?: string }
const SUBTITLES: Record<string, string> = { ST: 'Steam turbine', GT: 'Gas turbine' }
/** The sub heading set in Settings; ST and GT have one until someone changes it. */
export const subtitleOf = (a: Area) => a.subtitle ?? SUBTITLES[a.name] ?? ''
export interface Config { areas: Area[] }
export const DEFAULT_LIMITS: Limits = { replaceMm: 23, warnMm: 25 }
export const DEFAULT_CONFIG: Config = { areas: ['ST', 'GT'].map((name) => ({ name, ...DEFAULT_LIMITS })) }

export type Status = 'ok' | 'warn' | 'replace'
export const MARK: Record<Status, string> = { ok: '✓', warn: '▲', replace: '✕' }
export function statusOf(mm: number, c: Limits): Status {
  return mm <= c.replaceMm ? 'replace' : mm <= c.warnMm ? 'warn' : 'ok'
}

export const brushKey = (set: number, no: number) => `${set}-${no}`
export const brushName = (set: number, no: number) => `Set 0${set} No. ${no}`

/** Length now fitted, i.e. after any replacement. */
export const fitted = (r: Reading) => r.newLength ?? r.length

export interface BrushState {
  set: number
  no: number
  length: number
  status: Status
  current: number | null
  temperature: number | null
  /** mm per day since the brush was fitted; null when there is not enough data. */
  wearPerDay: number | null
  /** Estimated date the brush reaches the replace limit. */
  dueAt: number | null
}

const byDate = (a: Inspection, b: Inspection) => a.measuredAt - b.measuredAt

export function brushHistory(inspections: Inspection[], set: number, no: number) {
  return [...inspections].sort(byDate).flatMap((i) => {
    const r = i.readings.find((x) => x.set === set && x.no === no)
    return r ? [{ at: i.measuredAt, reading: r }] : []
  })
}

/** Current state of every brush. Pass the inspections of a single area. */
export function brushStates(inspections: Inspection[], limits: Limits): BrushState[] {
  return SETS.flatMap((set) =>
    Array.from({ length: BRUSHES_PER_SET }, (_, i) => i + 1).flatMap((no) => {
      const h = brushHistory(inspections, set, no)
      const last = h.at(-1)
      if (!last) return []
      const length = fitted(last.reading)

      // Wear is measured only over the life of the brush that is fitted now.
      let start = 0
      h.forEach((p, idx) => { if (p.reading.newLength !== null) start = idx })
      const days = (last.at - h[start].at) / DAY
      const worn = fitted(h[start].reading) - length
      const wearPerDay = days >= 1 && worn >= 0 ? worn / days : null
      const dueAt = length <= limits.replaceMm ? last.at
        : wearPerDay ? last.at + ((length - limits.replaceMm) / wearPerDay) * DAY
        : null
      return [{
        set, no, length, status: statusOf(length, limits),
        current: last.reading.current, temperature: last.reading.temperature,
        wearPerDay, dueAt,
      }]
    }),
  )
}

const cell = (v: string | number | null) => {
  if (v === null) return ''
  if (typeof v === 'number') return String(v)
  // A leading =,+,-,@ would run as a formula when opened in Excel.
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
  return `"${safe.replace(/"/g, '""')}"`
}

export function toCsv(inspections: Inspection[]): string {
  const head = ['Date', 'Time', 'Area', 'Technician', 'Set', 'No', 'Current (A)', 'Temperature (degC)', 'Length (mm)', 'New length (mm)']
  const rows = [...inspections].sort(byDate).flatMap((i) => {
    const [date, time] = toLocalInput(i.measuredAt).split('T')
    return i.readings.map((r) =>
      [date, time, i.area, i.createdByName, r.set, r.no, r.current, r.temperature, r.length, r.newLength].map(cell).join(','))
  })
  return [head.join(','), ...rows].join('\r\n')
}

/** Milliseconds to the value a datetime-local input expects. */
export function toLocalInput(ms: number) {
  const d = new Date(ms)
  return new Date(ms - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}
