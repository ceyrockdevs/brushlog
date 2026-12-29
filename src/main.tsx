import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { demoStore } from './demoStore'
import { firebaseStore } from './firebaseStore'
import type { Store } from './store'
import './styles.css'

const env = import.meta.env
const options = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

// Demo mode never runs in a production build: missing keys show an error instead.
let store: Store | null = null
if (Object.values(options).every(Boolean)) store = firebaseStore(options)
else if (env.DEV) store = demoStore()

/** Shows a way out instead of a blank page if a screen ever crashes. */
class CrashGuard extends Component<{ children: ReactNode }> {
  state = { crashed: false }
  static getDerivedStateFromError() { return { crashed: true } }
  render() {
    return !this.state.crashed ? this.props.children : (
      <main className="narrow card">
        <h1>Something went wrong</h1>
        <p>Readings you typed are still kept on this phone.</p>
        <button className="primary wide" onClick={() => location.reload()}>Reload</button>
      </main>
    )
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {store ? <CrashGuard><App store={store} /></CrashGuard> : (
      <main className="narrow card">
        <h1>BrushLog is not connected</h1>
        <p>Add the VITE_FIREBASE_* environment variables in Vercel, then redeploy.</p>
      </main>
    )}
  </StrictMode>,
)
