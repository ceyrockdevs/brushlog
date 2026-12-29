import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { authMessage } from './authMessage'
import EntryForm from './EntryForm'
import { DAY, isManager, type Config, type Inspection, type Profile } from './model'
import type { Store } from './store'

const Dashboard = lazy(() => import('./Dashboard'))
const History = lazy(() => import('./History'))
const Settings = lazy(() => import('./Settings'))

export default function App({ store }: { store: Store }) {
  const [profile, setProfile] = useState<Profile | null | undefined>()
  const [error, setError] = useState('')
  useEffect(() => store.onProfile((p) => { setProfile(p); setError('') }, setError), [store])

  return (
    <>
      {store.demo && <div className="demo">Demo mode: sample data, saved only in this browser</div>}
      {error && <p className="error banner" role="alert">{error}</p>}
      {profile === undefined ? <p className="narrow">Loading…</p>
        : profile === null ? <SignIn store={store} />
        : profile.role === 'pending' ? (
          <main className="narrow card">
            <h1>Waiting for access</h1>
            <p>Your account ({profile.email}) is ready. Ask an engineer or superintendent to give you a role.</p>
            <button onClick={() => store.signOut()}>Sign out</button>
          </main>
        ) : <Main key={profile.uid} store={store} profile={profile} />}
    </>
  )
}

const TABS = ['Dashboard', 'History', 'New inspection', 'Settings'] as const

function Main({ store, profile }: { store: Store; profile: Profile }) {
  const manager = isManager(profile.role)
  const [tab, setTab] = useState<(typeof TABS)[number]>('Dashboard')
  const [inspections, setInspections] = useState<Inspection[]>()
  const [config, setConfig] = useState<Config>()
  const [error, setError] = useState('')

  useEffect(() => store.onInspections(Date.now() - 365 * DAY, setInspections, setError), [store])
  useEffect(() => store.onConfig(setConfig, setError), [store])

  const ready = inspections && config
  return (
    <>
      <header>
        <strong className="brand">BrushLog</strong>
        {manager && (
          <nav>
            {TABS.map((t) => (
              <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>
            ))}
          </nav>
        )}
        <span className="who">{profile.name} · {profile.role}</span>
        <button onClick={() => store.signOut()}>Sign out</button>
      </header>
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        {!ready ? !error && <p>Loading…</p> : (
          <Suspense fallback={<p>Loading…</p>}>
            {!manager || tab === 'New inspection'
              ? <EntryForm store={store} profile={profile} config={config} inspections={inspections} />
              : tab === 'Dashboard' ? <Dashboard config={config} inspections={inspections} />
              : tab === 'History' ? <History store={store} config={config} inspections={inspections} />
              : <Settings store={store} profile={profile} config={config} />}
          </Suspense>
        )}
      </main>
    </>
  )
}

function SignIn({ store }: { store: Store }) {
  const [create, setCreate] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (f: () => Promise<void>, done = '') => {
    setBusy(true)
    setMessage('')
    try { await f(); setMessage(done) } catch (e) { setMessage(authMessage(e)) }
    setBusy(false)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(() => create ? store.signUp(name.trim(), email.trim(), password) : store.signIn(email.trim(), password))
  }

  if (store.demo) return (
    <main className="narrow card">
      <h1>BrushLog</h1>
      <p>Choose a role to try:</p>
      <div className="stack">
        {['technician', 'engineer', 'superintendent'].map((r) => (
          <button key={r} className="primary" onClick={() => store.signIn(`${r}@example.com`, '')}>{r}</button>
        ))}
      </div>
    </main>
  )

  return (
    <main className="narrow card">
      <h1>BrushLog</h1>
      <form className="stack" onSubmit={submit}>
        {create && <label>Full name<input required maxLength={80} pattern=".*\S.*" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>}
        <label>Email<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input required type="password" minLength={6} autoComplete={create ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{create ? 'Create account' : 'Sign in'}</button>
      </form>
      {message && <p role="alert">{message}</p>}
      <p className="row">
        <button onClick={() => { setCreate(!create); setMessage('') }}>{create ? 'I have an account' : 'Create an account'}</button>
        {!create && <button disabled={busy || !email} onClick={() => run(() => store.resetPassword(email.trim()), 'Password reset email sent.')}>Forgot password</button>}
      </p>
    </main>
  )
}
