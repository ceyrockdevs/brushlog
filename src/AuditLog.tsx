import { useEffect, useState } from 'react'
import { ACTION_LABEL, type AuditAction, type AuditEntry } from './audit'
import type { Profile } from './model'
import type { Store } from './store'
import { Chips, Icon, Skeleton, type IconName } from './ui'

const PAGE = 100
const LOOK: Record<AuditAction, [IconName, string]> = {
  inspection_saved: ['check', 'ok'],
  inspection_deleted: ['trash', 'replace'],
  user_added: ['people', 'info'],
  role_changed: ['people', 'info'],
  limits_changed: ['settings', 'warn'],
}
const FILTERS: { value: string; label: string; actions: AuditAction[] }[] = [
  { value: 'all', label: 'All', actions: Object.keys(ACTION_LABEL) as AuditAction[] },
  { value: 'inspections', label: 'Inspections', actions: ['inspection_saved', 'inspection_deleted'] },
  { value: 'people', label: 'People', actions: ['user_added', 'role_changed'] },
  { value: 'limits', label: 'Limits', actions: ['limits_changed'] },
]

export default function AuditLog({ store }: { store: Store }) {
  const [entries, setEntries] = useState<AuditEntry[]>()
  const [users, setUsers] = useState<Profile[]>([])
  const [max, setMax] = useState(PAGE)
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')
  useEffect(() => store.onAudit(max, setEntries, setError), [store, max])
  useEffect(() => store.onUsers(setUsers, setError), [store])

  const names = new Map(users.map((u) => [u.uid, u.name]))
  const { actions } = FILTERS.find((f) => f.value === filter)!
  const shown = entries?.filter((e) => actions.includes(e.action))

  return (
    <>
      <a className="back" href="#settings"><Icon name="left" />Settings</a>
      <h1>Audit log</h1>
      <p className="muted">Who changed what, newest first. Entries can't be edited or deleted in the app.</p>
      <Chips label="Show" value={filter} onChange={setFilter} options={FILTERS} />
      {error && <p className="error" role="alert">{error}</p>}
      {!shown ? !error && <Skeleton /> : shown.length ? (
        <ul className="card audit">
          {shown.map((e) => (
            <li key={e.id}>
              <span className={`dot ${LOOK[e.action][1]}`}><Icon name={LOOK[e.action][0]} /></span>
              <strong>{ACTION_LABEL[e.action]}</strong>
              <span>{e.detail}</span>
              <span className="muted">{names.get(e.by) ?? 'Unknown person'} · {new Date(e.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' })}</span>
            </li>
          ))}
        </ul>
      ) : <p className="card">{filter === 'all' ? 'Nothing recorded yet.' : `None in the latest ${max} entries.`}</p>}
      {entries && entries.length >= max && <button className="wide" onClick={() => setMax(max + PAGE)}>Load older entries</button>}
    </>
  )
}
