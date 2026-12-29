import { useEffect, useState, type FormEvent } from 'react'
import { authMessage } from './authMessage'
import { DEFAULT_LIMITS, ROLES, type Area, type Config, type Profile, type Role } from './model'
import type { Store } from './store'

interface Row { key: string; saved: boolean; name: string; replaceMm: string; warnMm: string }
const toRow = (a: Area, saved: boolean): Row =>
  ({ key: crypto.randomUUID(), saved, name: a.name, replaceMm: String(a.replaceMm), warnMm: String(a.warnMm) })

export default function Settings({ store, profile, config }: { store: Store; profile: Profile; config: Config }) {
  const [rows, setRows] = useState<Row[]>(() => config.areas.map((a) => toRow(a, true)))
  const [users, setUsers] = useState<Profile[]>([])
  const [person, setPerson] = useState({ name: '', email: '', role: 'technician' as Role })
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => store.onUsers(setUsers, setError), [store])

  const attempt = async (f: () => Promise<void>, done: string) => {
    setMessage('')
    setError('')
    try { await f(); setMessage(done) } catch (e) { setError(authMessage(e)) }
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    setMessage('')
    const areas = rows.map((r) => ({ name: r.name.trim(), replaceMm: Number(r.replaceMm), warnMm: Number(r.warnMm) }))
    if (areas.some((x) => !x.name)) return setError('Every area needs a name.')
    if (new Set(areas.map((x) => x.name.toLowerCase())).size < areas.length) return setError('Two areas have the same name.')
    const bad = areas.find((x) => x.warnMm < x.replaceMm)
    if (bad) return setError(`${bad.name}: the low warning must be the same as or above the replace limit.`)
    attempt(async () => {
      await store.saveConfig({ areas })
      setRows((rs) => rs.map((r) => ({ ...r, name: r.name.trim(), saved: true })))
    }, 'Settings saved.')
  }
  const addUser = async (e: FormEvent) => {
    e.preventDefault()
    const name = person.name.trim()
    const email = person.email.trim().toLowerCase()
    setAdding(true)
    await attempt(async () => {
      await store.createUser(name, email, person.role)
      setPerson({ name: '', email: '', role: 'technician' })
    }, store.demo ? `${name} added (demo only, no email sent).` : `${name} added. We emailed ${email} a link to set a password.`)
    setAdding(false)
  }
  const update = (key: string, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  return (
    <>
      <h1>Settings</h1>
      {message && <p className="success" role="status">✓ {message}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <form className="card" onSubmit={save}>
        <h2>Areas and length limits</h2>
        {rows.map((r) => (
          <div className="row filters" key={r.key}>
            <label>Area<input required maxLength={40} readOnly={r.saved} value={r.name} onChange={(e) => update(r.key, { name: e.target.value })} /></label>
            <label>Replace at or below (mm)<input type="number" step="any" min="0.1" max="100" required value={r.replaceMm} onChange={(e) => update(r.key, { replaceMm: e.target.value })} /></label>
            <label>Low warning at or below (mm)<input type="number" step="any" min="0.1" max="100" required value={r.warnMm} onChange={(e) => update(r.key, { warnMm: e.target.value })} /></label>
            <button type="button" disabled={rows.length === 1} aria-label={`Remove ${r.name || 'new area'}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>Remove</button>
          </div>
        ))}
        <div className="row">
          <button type="button" onClick={() => setRows([...rows, toRow({ name: '', ...DEFAULT_LIMITS }, false)])}>Add area</button>
          <button className="primary">Save</button>
        </div>
        <p className="muted">Changes apply when you save. Saved areas can't be renamed. Removing one keeps its inspections in History.</p>
      </form>
      <section className="card scroll">
        <h2>People</h2>
        <form className="row filters" onSubmit={addUser}>
          <label>Full name<input required maxLength={80} pattern=".*\S.*" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} /></label>
          <label>Email<input required type="email" value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} /></label>
          <label>Role
            <select value={person.role} onChange={(e) => setPerson({ ...person, role: e.target.value as Role })}>
              {ROLES.filter((r) => r !== 'pending').map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <button className="primary" disabled={adding}>{adding ? 'Adding…' : 'Add user'}</button>
        </form>
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.uid}>
                <td>{u.name}</td><td>{u.email}</td>
                <td>
                  <select aria-label={`Role for ${u.name}`} value={u.role} disabled={u.uid === profile.uid}
                    onChange={(e) => attempt(() => store.setRole(u.uid, e.target.value as Role), `${u.name} is now ${e.target.value}.`)}>
                    {ROLES.map((r) => <option key={r} value={r}>{r === 'pending' ? 'pending (no access)' : r}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
