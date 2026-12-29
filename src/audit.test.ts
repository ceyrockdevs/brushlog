import { expect, test } from 'vitest'
import { auditConfig, auditRole, auditSaved } from './audit'

const area = (name: string, replaceMm: number, warnMm: number) => ({ name, replaceMm, warnMm })

test('limit changes say what changed and nothing else', () => {
  const before = { areas: [area('ST', 23, 25), area('GT', 23, 25), area('Old', 20, 22)] }
  const after = { areas: [area('ST', 23, 25), area('GT', 26, 28), area('New', 20, 22)] }
  expect(auditConfig(before, after).detail).toBe(
    'GT: replace 23 mm, low 25 mm → replace 26 mm, low 28 mm; New added (replace 20 mm, low 22 mm); Old removed')
})

test('sub heading changes are described', () => {
  const st = area('ST', 23, 25)
  expect(auditConfig({ areas: [st] }, { areas: [{ ...st, subtitle: 'Unit 1' }] }).detail).toBe('ST sub heading: Steam turbine → Unit 1')
})

test('role changes and replacements are described', () => {
  expect(auditRole({ uid: '1', name: 'Ann', email: '', role: 'pending' }, 'engineer').detail).toBe('Ann: no access → engineer')
  const reading = { set: 1, no: 7, current: null, temperature: null, length: 23, newLength: 35 }
  expect(auditSaved({ id: '', area: 'ST', measuredAt: 0, createdBy: '', createdByName: '', readings: [reading] }).detail)
    .toBe('ST. Replaced: Set 01 No. 7 (23 → 35 mm)')
})
