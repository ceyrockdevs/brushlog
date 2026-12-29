import { expect, test } from 'vitest'
import { ALL_BRUSHES, checkRows, cleanNumber, EMPTY, parseNumber, rowProblem, type Row } from './entry'

const full = (patch: Record<string, Partial<Row>> = {}) =>
  Object.fromEntries(ALL_BRUSHES.map(({ key }) => [key, { ...EMPTY, length: '30', ...patch[key] }]))
const last = new Map(ALL_BRUSHES.map(({ key }) => [key, 31]))

test('numbers', () => {
  expect(cleanNumber('31,5 mm')).toBe('31.5')
  expect(['', '31.5', '31.', '.', '3.1.2', '-4'].map(parseNumber)).toEqual([null, 31.5, 31, NaN, NaN, -4])
})

test('blank, zero and impossible lengths are blocked', () => {
  for (const length of ['', '0', '-3', '330', '.']) expect(rowProblem('1-1', { ...EMPTY, length })?.field).toBe('length')
  expect(rowProblem('1-1', { ...EMPTY, length: '23', replaced: true })?.field).toBe('newLength')
})

test('a complete form gives 28 readings and no warnings', () => {
  const r = checkRows(full(), last)
  expect(r.readings).toHaveLength(28)
  expect([r.problems, r.warnings]).toEqual([[], []])
  expect(checkRows({}, last).problems).toHaveLength(28)
})

test('likely mistakes are warned about', () => {
  const r = checkRows(full({ '1-1': { length: '33' }, '1-2': { length: '3' }, '1-3': { replaced: true, newLength: '25' } }), last)
  expect(r.warnings).toHaveLength(3)
  expect(r.problems).toEqual([])
})

test('an unticked replacement ignores a leftover new length', () => {
  expect(checkRows(full({ '1-1': { newLength: '35' } }), last).readings[0].newLength).toBeNull()
})
