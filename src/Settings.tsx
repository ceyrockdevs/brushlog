import { useEffect, useState, type FormEvent } from 'react'
import { authMessage } from './authMessage'
import { DEFAULT_LIMITS, ROLES, type Area, type Config, type Profile, type Role } from './model'
import { parseNumber } from './entry'
import type { Store } from './store'
import { Chips, Message, NumberInput, useConfirm } from './ui'

interface Row { key: string; saved: boolean; name: string; replaceMm: string; warnMm: string }
const toRow = (a: Area, saved: boolean): Row =>
  ({ key: crypto.randomUUID(), saved, name: a.name, replaceMm: String(a.replaceMm), warnMm: String(a.warnMm) })

export default function Settings({ store, profile, config }: { store: Store; profile: Profile; config: Config }) {
  const [rows, setRows] = useState<Row[]>(() => config.areas.map((a) => toRow(a, true)))
  const [users, setUsers] = useState<Profile[]>([])
  const [person, setPerson] = useState({ name: '', email: '', role: 'technician' as Role })
  const [ask, dialog] = useConfirm()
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
    const areas = rows.map((r) => ({ name: r.name.trim(), replaceMm: parseNumber(r.replaceMm) ?? 0, warnMm: parseNumber(r.warnMm) ?? 0 }))
    if (areas.some((x) => !x.name)) return setError('Every area needs a name.')
    if (new Set(areas.map((x) => x.name.toLowerCase())).size < areas.length) return setError('Two areas have the same name.')
    const range = areas.find((x) => !(x.replaceMm > 0 && x.replaceMm <= 100 && x.warnMm > 0 && x.warnMm <= 100))
    if (range) return setError(`${range.name}: enter both limits, between 0 and 100 mm.`)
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

  const dirty = JSON.stringify(rows.map((r) => [r.name.trim(), parseNumber(r.replaceMm), parseNumber(r.warnMm)]))
    !== JSON.stringify(config.areas.map((a) => [a.name, a.replaceMm, a.warnMm]))
  const changeRole = async (u: Profile, role: Role) => {
    if (await ask({ title: `Change ${u.name} to ${role}?`, body: role === 'pending' ? 'They will lose access to the app.' : undefined, action: 'Change' }))
      attempt(() => store.setRole(u.uid, role), `${u.name} is now ${role}.`)
  }

  return (
    <>
      <h1>Settings</h1>
      {message && <Message ok text={message} onClose={() => setMessage('')} />}
      {error && <Message ok={false} text={error} onClose={() => setError('')} />}
      <form className="card" onSubmit={save} noValidate>
        <h2>Areas and length limits</h2>
        {rows.map((r) => (
          <fieldset key={r.key}>
            <legend>{r.saved ? r.name : 'New area'}</legend>
            {!r.saved && <label className="field">Area name<input maxLength={40} value={r.name} onChange={(e) => update(r.key, { name: e.target.value })} /></label>}
            <div className="two">
              <label className="field">Replace at (mm)<NumberInput value={r.replaceMm} onValue={(v) => update(r.key, { replaceMm: v })} /></label>
              <label className="field">Low warning at (mm)<NumberInput value={r.warnMm} onValue={(v) => update(r.key, { warnMm: v })} /></label>
            </div>
            <button type="button" disabled={rows.length === 1} aria-label={`Remove ${r.name || 'new area'}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>Remove</button>
          </fieldset>
        ))}
        <div className="two">
          <button type="button" onClick={() => setRows([...rows, toRow({ name: '', ...DEFAULT_LIMITS }, false)])}>Add area</button>
          <button className="primary" disabled={!dirty}>{dirty ? 'Save changes' : 'Saved'}</button>
        </div>
        <p className="muted">Removing an area keeps its inspections in History. Saved areas can't be renamed.</p>
      </form>

      <form className="card stack" onSubmit={addUser}>
        <h2>Add a person</h2>
        <label className="field">Full name<input required maxLength={80} pattern=".*\S.*" autoComplete="off" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} /></label>
        <label className="field">Email<input required type="email" autoComplete="off" value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} /></label>
        <Chips label="Role" value={person.role} onChange={(role) => setPerson({ ...person, role })} options={ROLES.filter((r) => r !== 'pending').map((r) => ({ value: r, label: r }))} />
        <button className="primary" disabled={adding}>{adding ? 'Adding…' : 'Add person'}</button>
      </form>

      <section className="card">
        <h2>People</h2>
        <ul className="people">
          {[...users].sort((a, b) => Number(b.role === 'pending') - Number(a.role === 'pending') || a.name.localeCompare(b.name)).map((u) => (
            <li key={u.uid}>
              <span><strong>{u.name}{u.uid === profile.uid && ' (you)'}</strong><span className="muted">{u.email}</span></span>
              <select aria-label={`Role for ${u.name}`} value={u.role} disabled={u.uid === profile.uid} onChange={(e) => changeRole(u, e.target.value as Role)}>
                {ROLES.map((r) => <option key={r} value={r}>{r === 'pending' ? 'no access' : r}</option>)}
              </select>
            </li>
          ))}
        </ul>
      </section>
      {dialog}
    </>
  )
}
