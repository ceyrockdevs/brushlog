import { auditConfig, auditDeleted, auditRole, auditSaved, auditUserAdded, type AuditEntry, type NewAudit } from './audit'
import { DAY, DEFAULT_CONFIG, type Config, type Inspection, type Profile, type Role } from './model'
import type { Store } from './store'

// Local-only stand-in for Firebase, used by `npm run dev` before keys are set.
// The newest inspection is the paper sheet; the earlier ones are made up.
const SHEET = [
  [31, 24, 26, 33, 35, 33, 23, 25, 24, 26, 34, 27, 28, 26],
  [38, 34, 33, 35, 34, 33, 26, 33, 33, 32, 27, 28, 36, 31],
]

function sample(): Inspection[] {
  const end = new Date(2026, 11, 29, 10).getTime()
  return Array.from({ length: 8 }, (_, i) => {
    const weeks = 7 - i
    return {
      id: `sample-${i}`, area: 'ST', measuredAt: end - weeks * 7 * DAY,
      createdBy: 'technician', createdByName: 'Demo technician',
      readings: SHEET.flatMap((lengths, s) => lengths.map((mm, n) => ({
        set: s + 1, no: n + 1, current: null, temperature: null,
        length: mm + Math.round(weeks * (0.4 + ((n * 3 + s) % 5) * 0.12)),
        newLength: weeks === 0 && s === 0 && n === 6 ? 35 : null,
      }))),
    }
  })
}

interface State { me: Profile | null; users: Profile[]; inspections: Inspection[]; config: Config; audit: AuditEntry[] }
const KEY = 'brushlog-demo-3'

export function demoStore(): Store {
  const users = (['technician', 'engineer', 'superintendent', 'pending'] as Role[])
    .map((role) => ({ uid: role, name: `Demo ${role}`, email: `${role}@example.com`, role }))
  const saved = localStorage.getItem(KEY)
  let state: State = { me: null, users, inspections: sample(), config: DEFAULT_CONFIG, audit: [], ...(saved && JSON.parse(saved)) }
  const subs = new Set<() => void>()
  const set = (patch: Partial<State>) => {
    state = { ...state, ...patch }
    localStorage.setItem(KEY, JSON.stringify(state))
    subs.forEach((f) => f())
  }
  const log = (a: NewAudit) => ({ audit: [{ ...a, id: crypto.randomUUID(), at: Date.now(), by: state.me!.uid }, ...state.audit] })
  const watch = (f: () => void) => { subs.add(f); f(); return () => { subs.delete(f) } }

  return {
    demo: true,
    onProfile: (cb) => watch(() => cb(state.users.find((u) => u.uid === state.me?.uid) ?? null)),
    async signIn(email) {
      const me = state.users.find((u) => u.email === email)
      if (!me) throw new Error('No demo user with that email.')
      set({ me })
    },
    async signUp() { throw new Error('Sign-up needs Firebase. Pick a demo role instead.') },
    async resetPassword() { throw new Error('Password reset needs Firebase.') },
    async signOut() { set({ me: null }) },
    onInspections: (since, cb) => watch(() => cb(state.inspections.filter((i) => i.measuredAt >= since))),
    async saveInspection(i) {
      if (!state.inspections.some((x) => x.id === i.id)) set({ inspections: [...state.inspections, i], ...log(auditSaved(i)) })
    },
    async deleteInspection(i) { set({ inspections: state.inspections.filter((x) => x.id !== i.id), ...log(auditDeleted(i)) }) },
    onConfig: (cb) => watch(() => cb(state.config)),
    async saveConfig(config, before) { set({ config, ...log(auditConfig(before, config)) }) },
    onUsers: (cb) => watch(() => cb(state.users)),
    async createUser(name, email, role) {
      if (state.users.some((u) => u.email === email)) throw new Error('That email already has an account.')
      set({ users: [...state.users, { uid: crypto.randomUUID(), name, email, role }], ...log(auditUserAdded(name, email, role)) })
    },
    async setRole(user, role) {
      set({ users: state.users.map((u) => (u.uid === user.uid ? { ...u, role } : u)), ...log(auditRole(user, role)) })
    },
    onAudit: (max, cb) => watch(() => cb(state.audit.slice(0, max))),
  }
}
