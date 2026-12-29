import { BRUSHES_PER_SET, brushKey, brushName, SETS, type Reading } from './model'

export interface Row { length: string; current: string; temperature: string; replaced: boolean; newLength: string }
export const EMPTY: Row = { length: '', current: '', temperature: '', replaced: false, newLength: '' }

/** Keeps only what a number can contain. Phones in some languages type a comma for the decimal point. */
export const cleanNumber = (s: string) => s.replace(/,/g, '.').replace(/[^\d.-]/g, '')

/** null when blank, NaN when it is not a number. */
export const parseNumber = (s: string) =>
  s.trim() === '' ? null : /^-?(\d+\.?\d*|\.\d+)$/.test(s.trim()) ? Number(s) : NaN

const validLength = (n: number | null): n is number => n !== null && n > 0 && n <= 100

export interface Problem { key: string; field: 'length' | 'current' | 'temperature' | 'newLength'; text: string }

/** What stops a row from being saved, or null. A blank length counts as a problem. */
export function rowProblem(key: string, r: Row): Problem | null {
  if (!validLength(parseNumber(r.length))) return { key, field: 'length', text: r.length ? 'Length must be between 0 and 100 mm' : 'Length is missing' }
  if (Number.isNaN(parseNumber(r.current))) return { key, field: 'current', text: 'Current is not a number' }
  if (Number.isNaN(parseNumber(r.temperature))) return { key, field: 'temperature', text: 'Temperature is not a number' }
  if (r.replaced && !validLength(parseNumber(r.newLength))) return { key, field: 'newLength', text: 'Enter the new brush length' }
  return null
}

export const ALL_BRUSHES = SETS.flatMap((set) =>
  Array.from({ length: BRUSHES_PER_SET }, (_, i) => ({ set, no: i + 1, key: brushKey(set, i + 1) })))

/** A drop bigger than this since last time is probably a typing mistake. */
export const BIG_DROP_MM = 5

export function checkRows(rows: Record<string, Row>, previous: Map<string, number>) {
  const problems: Problem[] = []
  const warnings: string[] = []
  const readings: Reading[] = []
  for (const { set, no, key } of ALL_BRUSHES) {
    const r = rows[key] ?? EMPTY
    const problem = rowProblem(key, r)
    if (problem) { problems.push(problem); continue }
    const length = parseNumber(r.length)!
    const newLength = r.replaced ? parseNumber(r.newLength) : null
    const last = previous.get(key)
    const name = brushName(set, no)
    if (last !== undefined && length > last) warnings.push(`${name}: ${length} mm is longer than last time (${last} mm). Was it replaced?`)
    if (last !== undefined && last - length > BIG_DROP_MM) warnings.push(`${name}: ${length} mm is much shorter than last time (${last} mm).`)
    if (newLength !== null && newLength <= length) warnings.push(`${name}: the new brush (${newLength} mm) is not longer than the old one (${length} mm).`)
    readings.push({ set, no, current: parseNumber(r.current), temperature: parseNumber(r.temperature), length, newLength })
  }
  return { problems, warnings, readings }
}
