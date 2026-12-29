import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type FormEvent } from 'react'
import { authMessage } from './authMessage'
import EntryForm from './EntryForm'
import { DAY, isEngineer, isManager, type Config, type Inspection, type Profile } from './model'
import { roleLabel } from './audit'
import type { Store } from './store'
import { Icon, Logo, Skeleton, Splash, type IconName } from './ui'

const Dashboard = lazy(() => import('./Dashboard'))
const History = lazy(() => import('./History'))
const AuditLog = lazy(() => import('./AuditLog'))
const UserRoles = lazy(() => import('./UserRoles'))
const Settings = lazy(() => import('./Settings'))

export default function App({ store }: { store: Store }) {
  const [profile, setProfile] = useState<Profile | null | undefined>()
  const [error, setError] = useState('')
  useEffect(() => store.onProfile((p) => { setProfile(p); setError('') }, setError), [store])

  return (
    <>
      {store.demo && <div className="demo">Demo mode: sample data, saved only in this browser</div>}
      {error && <p className="error banner" role="alert">{error}</p>}
      {profile === undefined ? !error && <Splash />
        : profile === null ? <SignIn store={store} />
        : profile.role === 'pending' ? (
          <main className="narrow card">
            <h1>Waiting for access</h1>
            <p>Your account ({profile.email}) is ready. Ask an engineer to give you a role.</p>
            <button onClick={() => store.signOut()}>Sign out</button>
          </main>
        ) : <Main key={profile.uid} store={store} profile={profile} />}
    </>
  )
}

const TABS: { id: string; label: string; icon: IconName }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'new', label: 'New', icon: 'plus' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
]
// Pages opened from Settings, for engineers only.
const SUBPAGES = ['roles', 'audit']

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
  const tab = !manager ? 'new' : (SUBPAGES.includes(hash) && isEngineer(profile.role)) || TABS.some((t) => t.id === hash) ? hash : 'dashboard'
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
        <strong className="brand"><Logo />BrushLog</strong>
        {manager && (
          <nav aria-label="Main">
            {TABS.map((t) => (
              <a key={t.id} href={`#${t.id}`} aria-current={t.id === (SUBPAGES.includes(tab) ? 'settings' : tab) ? 'page' : undefined}>
                <span className={`nav-icon ${t.id}`}><Icon name={t.icon} /></span>{t.label}
              </a>
            ))}
          </nav>
        )}
        <span className="who">{profile.name}<small>{roleLabel(profile.role)}</small></span>
        <button onClick={() => store.signOut()}>Sign out</button>
      </header>
      {!online && <p className="offline" role="status">No connection. What you type is kept on this phone.</p>}
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        {!inspections || !config ? !error && <Skeleton online={online} /> : (
          <Suspense fallback={<Skeleton />}>
            {tab === 'new' ? <EntryForm store={store} profile={profile} config={config} inspections={inspections} />
              : tab === 'dashboard' ? <Dashboard config={config} inspections={inspections} name={profile.name} />
              : tab === 'history' ? <History store={store} config={config} inspections={inspections} />
              : tab === 'roles' ? <UserRoles store={store} profile={profile} />
              : tab === 'audit' ? <AuditLog store={store} />
              : <Settings store={store} config={config} engineer={isEngineer(profile.role)} />}
          </Suspense>
        )}
      </main>
    </div>
  )
}

function Brand() {
  return <div className="welcome-brand"><Logo /><h1>BrushLog</h1><p>Generator carbon brush inspections</p></div>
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
    <main className="narrow card welcome">
      <Brand />
      <p>Choose a role to try:</p>
      <div className="stack">
        {['technician', 'engineer', 'superintendent'].map((r) => (
          <button key={r} onClick={() => store.signIn(`${r}@example.com`, '')}>{r}</button>
        ))}
      </div>
    </main>
  )

  return (
    <main className="narrow card welcome">
      <Brand />
      <h2>{create ? 'Create your account' : 'Sign in'}</h2>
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
