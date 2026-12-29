import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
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

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 4v3h6V4z' },
  { id: 'new', label: 'New', icon: 'M12 5v14M5 12h14' },
  { id: 'history', label: 'History', icon: 'M4 6h16M4 12h16M4 18h16' },
  { id: 'settings', label: 'Settings', icon: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4' },
]

// The tab lives in the URL so the phone's Back button moves between tabs.
const onHash = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }
const onNetwork = (f: () => void) => {
  addEventListener('online', f)
  addEventListener('offline', f)
  return () => { removeEventListener('online', f); removeEventListener('offline', f) }
}

function Main({ store, profile }: { store: Store; profile: Profile }) {
  const manager = isManager(profile.role)
  const hash = useSyncExternalStore(onHash, () => location.hash.slice(1))
  const online = useSyncExternalStore(onNetwork, () => navigator.onLine)
  const tab = !manager ? 'new' : TABS.some((t) => t.id === hash) ? hash : 'dashboard'
  const [inspections, setInspections] = useState<Inspection[]>()
  const [config, setConfig] = useState<Config>()
  const [error, setError] = useState('')

  useEffect(() => store.onInspections(Date.now() - 365 * DAY, setInspections, setError), [store])
  useEffect(() => store.onConfig(setConfig, setError), [store])
  // Braces matter: newer browsers return a promise from scrollTo, which React would take as a clean-up.
  useEffect(() => { scrollTo(0, 0) }, [tab])

  return (
    <div className={manager ? 'app with-nav' : 'app'}>
      <header>
        <strong className="brand">BrushLog</strong>
        {manager && (
          <nav aria-label="Main">
            {TABS.map((t) => (
              <a key={t.id} href={`#${t.id}`} aria-current={t.id === tab ? 'page' : undefined}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={t.icon} /></svg>{t.label}
              </a>
            ))}
          </nav>
        )}
        <span className="who">{profile.name}</span>
        <button onClick={() => store.signOut()}>Sign out</button>
      </header>
      {!online && <p className="offline" role="status">No connection. What you type is kept on this phone.</p>}
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        {!inspections || !config ? !error && <p>{online ? 'Loading…' : 'Waiting for a connection…'}</p> : (
          <Suspense fallback={<p>Loading…</p>}>
            {tab === 'new' ? <EntryForm store={store} profile={profile} config={config} inspections={inspections} />
              : tab === 'dashboard' ? <Dashboard config={config} inspections={inspections} />
              : tab === 'history' ? <History store={store} config={config} inspections={inspections} />
              : <Settings store={store} profile={profile} config={config} />}
          </Suspense>
        )}
      </main>
    </div>
  )
}

function SignIn({ store }: { store: Store }) {
  const [create, setCreate] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [show, setShow] = useState(false)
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
        <label>Password<input required type={show ? 'text' : 'password'} autoCapitalize="none" minLength={6} autoComplete={create ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <label className="switch"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
        <button className="primary" disabled={busy}>{create ? 'Create account' : 'Sign in'}</button>
      </form>
      {message && <p role="alert">{message}</p>}
      <p className="stack">
        <button onClick={() => { setCreate(!create); setMessage('') }}>{create ? 'I have an account' : 'Create an account'}</button>
        {!create && <button disabled={busy} onClick={() => email.trim() ? run(() => store.resetPassword(email.trim()), 'If that email has an account, we sent it a reset link. Check spam too.') : setMessage('Type your email above first, then tap Forgot password.')}>Forgot password</button>}
      </p>
    </main>
  )
}
