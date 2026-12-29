import { expect, test } from 'vitest'
import { brushStates, DAY, DEFAULT_LIMITS, statusOf, toCsv, type Inspection } from './model'

const insp = (day: number, length: number, newLength: number | null = null, name = 'A'): Inspection => ({
  id: String(day), area: 'ST', measuredAt: day * DAY, createdBy: 'u', createdByName: name,
  readings: [{ set: 1, no: 7, current: null, temperature: null, length, newLength }],
})

test('status uses inclusive limits', () => {
  expect([22, 23, 24, 25, 26].map((n) => statusOf(n, DEFAULT_LIMITS)))
    .toEqual(['replace', 'replace', 'warn', 'warn', 'ok'])
})

test('the same length can differ in status between areas', () => {
  const status = (replaceMm: number) => brushStates([insp(0, 28)], { replaceMm, warnMm: replaceMm + 2 })[0].status
  expect([status(23), status(27), status(30)]).toEqual(['ok', 'warn', 'replace'])
})

test('wear rate and due date', () => {
  const [s] = brushStates([insp(10, 30), insp(0, 35)], DEFAULT_LIMITS)
  expect(s.wearPerDay).toBeCloseTo(0.5)
  expect(s.dueAt).toBeCloseTo(24 * DAY)
})

test('replacement resets length and wear', () => {
  const [just] = brushStates([insp(0, 30), insp(10, 23, 35)], DEFAULT_LIMITS)
  expect(just).toMatchObject({ length: 35, status: 'ok', wearPerDay: null, dueAt: null })
  const [later] = brushStates([insp(0, 30), insp(10, 23, 35), insp(20, 33)], DEFAULT_LIMITS)
  expect(later.wearPerDay).toBeCloseTo(0.2)
})

test('csv neutralises formulas in names', () => {
  expect(toCsv([insp(0, 30, null, '=HYPERLINK("x")')])).toContain(`"'=HYPERLINK(""x"")"`)
})
