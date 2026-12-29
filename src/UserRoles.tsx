import { useEffect, useState, type FormEvent } from 'react'
import { roleLabel, roleName } from './audit'
import { authMessage } from './authMessage'
import { ROLES, type Profile, type Role } from './model'
import type { Store } from './store'
import { Chips, Icon, Message, useConfirm } from './ui'

export default function UserRoles({ store, profile }: { store: Store; profile: Profile }) {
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
  const changeRole = async (u: Profile, role: Role) => {
    if (await ask({ title: `Change ${u.name} to ${roleName(role)}?`, body: role === 'pending' ? 'They will lose access to the app.' : undefined, action: 'Change' }))
      attempt(() => store.setRole(u, role), role === 'pending' ? `${u.name} no longer has access.` : `${u.name} is now ${roleName(role)}.`)
  }

  return (
    <>
      <a className="back" href="#settings"><Icon name="left" />Settings</a>
      <h1>User roles</h1>
      {message && <Message ok text={message} onClose={() => setMessage('')} />}
      {error && <Message ok={false} text={error} onClose={() => setError('')} />}
      <section className="card">
        <h2>What each role can do</h2>
        <ul className="plain">
          <li><strong>Technician:</strong> enter inspections</li>
          <li><strong>Superintendent:</strong> dashboard, history, inspections and length limits</li>
          <li><strong>Engineer:</strong> everything a superintendent can do, plus user roles and the audit log</li>
          <li><strong>No access:</strong> can sign in but sees nothing</li>
        </ul>
      </section>

      <form className="card stack" onSubmit={addUser}>
        <h2>Add a person</h2>
        <label className="field">Full name<input required maxLength={80} pattern=".*\S.*" autoComplete="off" value={person.name} onChange={(e) => setPerson({ ...person, name: e.target.value })} /></label>
        <label className="field">Email<input required type="email" autoComplete="off" value={person.email} onChange={(e) => setPerson({ ...person, email: e.target.value })} /></label>
        <Chips label="Role" value={person.role} onChange={(role) => setPerson({ ...person, role })} options={ROLES.filter((r) => r !== 'pending').map((r) => ({ value: r, label: roleLabel(r) }))} />
        <button className="primary" disabled={adding}>{adding ? 'Adding…' : 'Add person'}</button>
      </form>

      <section className="card">
        <h2>People</h2>
        <ul className="people">
          {[...users].sort((a, b) => Number(b.role === 'pending') - Number(a.role === 'pending') || a.name.localeCompare(b.name)).map((u) => (
            <li key={u.uid}>
              <span className={u.role === 'pending' ? 'dot' : 'dot info'} aria-hidden="true">{u.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
              <span className="person"><strong>{u.name}{u.uid === profile.uid && ' (you)'}</strong><span className="muted">{u.email}</span></span>
              <select aria-label={`Role for ${u.name}`} value={u.role} disabled={u.uid === profile.uid} onChange={(e) => changeRole(u, e.target.value as Role)}>
                {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
              </select>
            </li>
          ))}
        </ul>
      </section>
      {dialog}
    </>
  )
}
