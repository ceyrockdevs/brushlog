import type { AuditEntry } from './audit'
import type { Config, Inspection, Profile, Role } from './model'

type Unsub = () => void
type OnError = (message: string) => void

export interface Store {
  demo: boolean
  /** undefined while loading, null when signed out. */
  onProfile(cb: (p: Profile | null) => void, err: OnError): Unsub
  signIn(email: string, password: string): Promise<void>
  signUp(name: string, email: string, password: string): Promise<void>
  resetPassword(email: string): Promise<void>
  signOut(): Promise<void>
  onInspections(since: number, cb: (i: Inspection[]) => void, err: OnError): Unsub
  /** Saving the same id twice is a no-op, so a retry never creates a duplicate. */
  // measuredAt is replaced by the server's time, so a wrong phone clock does not matter.
  saveInspection(i: Inspection): Promise<void>
  deleteInspection(i: Inspection): Promise<void>
  onConfig(cb: (c: Config) => void, err: OnError): Unsub
  saveConfig(c: Config, before: Config): Promise<void>
  onUsers(cb: (u: Profile[]) => void, err: OnError): Unsub
  /** Creates the account and emails the person a link to set their password. */
  createUser(name: string, email: string, role: Role): Promise<void>
  setRole(user: Profile, role: Role): Promise<void>
  /** The newest entries first. Every change above adds one in the same write. */
  onAudit(max: number, cb: (a: AuditEntry[]) => void, err: OnError): Unsub
}
