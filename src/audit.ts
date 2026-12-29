import { brushName, subtitleOf, type Config, type Inspection, type Profile, type Role } from './model'

export type AuditAction = 'inspection_saved' | 'inspection_deleted' | 'user_added' | 'role_changed' | 'limits_changed'
/** `by` is the user's id; the name is looked up when shown, so it cannot be faked in the entry. */
export interface AuditEntry { id: string; at: number; by: string; action: AuditAction; detail: string }
export type NewAudit = Pick<AuditEntry, 'action' | 'detail'>

export const ACTION_LABEL: Record<AuditAction, string> = {
  inspection_saved: 'Inspection saved',
  inspection_deleted: 'Inspection deleted',
  user_added: 'Person added',
  role_changed: 'Role changed',
  limits_changed: 'Areas or limits changed',
}

export const roleName = (r: Role) => (r === 'pending' ? 'no access' : r)
export const roleLabel = (r: Role) => roleName(r).replace(/^./, (c) => c.toUpperCase())
const entry = (action: AuditAction, detail: string): NewAudit => ({ action, detail: detail.slice(0, 1000) })

export function auditSaved(i: Inspection) {
  const replaced = i.readings.filter((r) => r.newLength !== null)
    .map((r) => `${brushName(r.set, r.no)} (${r.length} → ${r.newLength} mm)`)
  return entry('inspection_saved', replaced.length ? `${i.area}. Replaced: ${replaced.join(', ')}` : `${i.area}. No brushes replaced`)
}

export const auditDeleted = (i: Inspection) =>
  entry('inspection_deleted', `${i.area}, ${new Date(i.measuredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}, entered by ${i.createdByName}`)

export const auditUserAdded = (name: string, email: string, role: Role) => entry('user_added', `${name} (${email}) as ${roleName(role)}`)

export const auditRole = (u: Profile, role: Role) => entry('role_changed', `${u.name}: ${roleName(u.role)} → ${roleName(role)}`)

export function auditConfig(before: Config, after: Config) {
  const limits = (a: Config['areas'][number]) => `replace ${a.replaceMm} mm, low ${a.warnMm} mm`
  const changes = after.areas.flatMap((a) => {
    const old = before.areas.find((x) => x.name === a.name)
    if (!old) return [`${a.name} added (${limits(a)})`]
    return [
      ...(limits(old) === limits(a) ? [] : [`${a.name}: ${limits(old)} → ${limits(a)}`]),
      ...(subtitleOf(old) === subtitleOf(a) ? [] : [`${a.name} sub heading: ${subtitleOf(old) || 'none'} → ${subtitleOf(a) || 'none'}`]),
    ]
  })
  const removed = before.areas.filter((a) => !after.areas.some((x) => x.name === a.name)).map((a) => `${a.name} removed`)
  return entry('limits_changed', [...changes, ...removed].join('; ') || 'No change')
}
