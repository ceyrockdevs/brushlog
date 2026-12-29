import { StrictMode } from 'react'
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {store ? <App store={store} /> : (
      <main className="narrow card">
        <h1>BrushLog is not connected</h1>
        <p>Add the VITE_FIREBASE_* environment variables in Vercel, then redeploy.</p>
      </main>
    )}
  </StrictMode>,
)
