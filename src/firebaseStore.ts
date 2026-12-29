import { deleteApp, initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword, getAuth, initializeAuth, inMemoryPersistence, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut, updateProfile, type User,
} from 'firebase/auth'
import {
  collection, deleteDoc, doc, getFirestore, onSnapshot, orderBy, query, runTransaction,
  serverTimestamp, setDoc, Timestamp, updateDoc, where,
} from 'firebase/firestore'
import { DEFAULT_CONFIG, type Config, type Inspection, type Profile } from './model'
import type { Store } from './store'

export function firebaseStore(options: Record<string, string>): Store {
  const app = initializeApp(options)
  const auth = getAuth(app)
  const db = getFirestore(app)
  const configRef = doc(db, 'settings', 'config')

  // True while signUp runs, so the profile listener does not save an unnamed profile first.
  let signingUp = false

  const createProfile = (u: User, name: string) =>
    setDoc(doc(db, 'users', u.uid), { name: name.slice(0, 80), email: u.email, role: 'pending' })

  return {
    demo: false,
    onProfile(cb, err) {
      let stop = () => {}
      const stopAuth = onAuthStateChanged(auth, (u) => {
        stop()
        stop = () => {}
        if (!u) return cb(null)
        stop = onSnapshot(doc(db, 'users', u.uid), { includeMetadataChanges: true }, (s) => {
          if (s.exists()) return cb({ uid: u.uid, ...s.data() } as Profile)
          // Covers accounts added in the Firebase console and interrupted sign-ups.
          if (!s.metadata.fromCache && !signingUp) {
            createProfile(u, u.displayName || u.email || 'User').catch((e) => err(e.message))
          }
        }, (e) => err(e.message))
      })
      return () => { stop(); stopAuth() }
    },
    async signIn(email, password) { await signInWithEmailAndPassword(auth, email, password) },
    async signUp(name, email, password) {
      signingUp = true
      try {
        const { user } = await createUserWithEmailAndPassword(auth, email, password)
        await updateProfile(user, { displayName: name })
        await createProfile(user, name)
      } finally {
        signingUp = false
      }
    },
    resetPassword: (email) => sendPasswordResetEmail(auth, email),
    signOut: () => signOut(auth),
    onInspections: (since, cb, err) =>
      onSnapshot(
        // Metadata changes are needed to hear that an empty result is confirmed by the server.
        query(collection(db, 'inspections'), where('measuredAt', '>=', Timestamp.fromMillis(since)), orderBy('measuredAt', 'desc')),
        { includeMetadataChanges: true },
        (s) => {
          // Offline at start-up Firestore reports an empty result; wait for the real one.
          if (s.metadata.fromCache && s.empty) return
          cb(s.docs.map((d) => ({
            ...d.data(), id: d.id, measuredAt: (d.data({ serverTimestamps: 'estimate' }).measuredAt as Timestamp).toMillis(),
          }) as Inspection))
        },
        (e) => err(e.message),
      ),
    // A transaction fails when offline instead of queueing silently.
    async saveInspection({ id, ...data }) {
      await runTransaction(db, async (t) => {
        const ref = doc(db, 'inspections', id)
        if (!(await t.get(ref)).exists()) t.set(ref, { ...data, measuredAt: serverTimestamp() })
      })
    },
    deleteInspection: (id) => deleteDoc(doc(db, 'inspections', id)),
    onConfig: (cb, err) =>
      onSnapshot(configRef, { includeMetadataChanges: true }, (s) => {
        // Never show the default areas just because the phone is offline.
        if (!s.exists() && s.metadata.fromCache) return
        cb(s.exists() ? (s.data() as Config) : DEFAULT_CONFIG)
      }, (e) => err(e.message)),
    saveConfig: (c) => setDoc(configRef, c),
    onUsers: (cb, err) =>
      onSnapshot(collection(db, 'users'), (s) => cb(s.docs.map((d) => ({ uid: d.id, ...d.data() }) as Profile)), (e) => err(e.message)),
    async createUser(name, email, role) {
      // Creating an account signs it in, so use a throwaway app to keep the manager signed in here.
      const temp = initializeApp(options, crypto.randomUUID())
      try {
        const tempAuth = initializeAuth(temp, { persistence: inMemoryPersistence })
        // Random password nobody sees; the person sets their own from the email.
        const { user } = await createUserWithEmailAndPassword(tempAuth, email, `Aa1!${crypto.randomUUID()}`)
        try {
          await setDoc(doc(db, 'users', user.uid), { name, email: user.email, role })
        } catch (e) {
          await user.delete().catch(() => {})
          throw e
        }
        try {
          await sendPasswordResetEmail(auth, email)
        } catch {
          throw new Error('The account was created, but the email was not sent. Ask them to use "Forgot password" on the sign-in page.')
        }
      } finally {
        await deleteApp(temp)
      }
    },
    setRole: (uid, role) => updateDoc(doc(db, 'users', uid), { role }),
  }
}
