import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { cleanNumber } from './entry'

const ICONS = {
  dashboard: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 4v3h6V4z',
  plus: 'M12 5v14M5 12h14',
  history: 'M12 7v5l3 2M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4M3.5 4v4.4h4.4',
  settings: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 3-5.5 6.5-5.5s6.5 1.9 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2.200 .7 3.500 2.500 3.500 5.200',
  log: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  alert: 'M12 4L2.800 20h18.400zM12 10v4.500M12 17.300v.1',
  cross: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13',
  clock: 'M12 7v5l3 2M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17z',
  swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
  download: 'M12 4v11M7 11l5 5 5-5M4 20h16',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
}
export type IconName = keyof typeof ICONS
export function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
}

/** A carbon brush with a power bolt, resting on the generator's slip ring. Keep public/icon.svg the same. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M9 2h14a2.500 2.500 0 0 1 2.500 2.500v16.200Q16 14.800 6.500 20.700V4.500A2.500 2.500 0 0 1 9 2z" fill="#fff" />
      <path d="M18 4l-6.200 7.300h3.700L14 16.200l6.200-7.300h-3.700z" fill="#d9691e" />
      <path d="M3 27.500Q16 18.500 29 27.500" fill="none" stroke="#e98b45" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

/** Opening screen. index.html holds the same markup, so there is no jump when the app starts. */
export function Splash() {
  return (
    <div className="splash" role="status">
      <img src="/icon.svg" alt="" width="104" height="104" /><strong>BrushLog</strong><span className="splash-bar" />
      <span className="sr-only">Loading</span><p className="slow">Still loading. Check your connection.</p>
    </div>
  )
}

/** Placeholder cards in the shape of a page, shown while its data loads. */
export function Skeleton({ online = true }: { online?: boolean }) {
  return (
    <div className="skeleton" role="status">
      <span className="sr-only">Loading</span>
      {!online && <p className="card">Waiting for a connection. This page will open by itself.</p>}
      <div className="bone title" />
      <div className="bones"><div className="bone" /><div className="bone" /><div className="bone" /></div>
      <div className="bone block" />
      <div className="bone block" />
      {online && <p className="slow">Still loading. Check your connection.</p>}
    </div>
  )
}

interface Ask { title: string; body?: ReactNode; action: string; cancel?: string; danger?: boolean }

/** `ask()` opens a dialog and resolves to true when the action button is tapped. */
export function useConfirm() {
  const [open, setOpen] = useState<Ask & { done: (ok: boolean) => void }>()
  const ask = (a: Ask) => new Promise<boolean>((done) => setOpen({ ...a, done }))
  const finish = (ok: boolean) => { open?.done(ok); setOpen(undefined) }
  const dialog = open && (
    <dialog aria-labelledby="dialog-title" ref={(el) => { if (el && !el.open) el.showModal() }} onCancel={(e) => { e.preventDefault(); finish(false) }}>
      <h2 id="dialog-title">{open.title}</h2>
      <div className="dialog-body">{open.body}</div>
      <div className="dialog-actions">
        <button type="button" onClick={() => finish(false)}>{open.cancel ?? 'Cancel'}</button>
        <button type="button" className={open.danger ? 'primary danger' : 'primary'} onClick={() => finish(true)}>{open.action}</button>
      </div>
    </dialog>
  )
  return [ask, dialog] as const
}

type NumberProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onValue: (v: string) => void }

/** Opens the number keypad on phones and accepts a comma or a point. */
export function NumberInput({ onValue, ...rest }: NumberProps) {
  return <input type="text" inputMode="decimal" autoComplete="off" maxLength={8} {...rest} onChange={(e) => onValue(cleanNumber(e.target.value))} />
}

export function Chips<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      <span className="chips-label">{label}</span>
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  )
}

/** Equal-width area buttons with an optional sub heading. */
export function AreaTabs({ heading = 'Area', options, value, onChange }: {
  heading?: string; options: { value: string; label: string; sub?: string }[]; value: string; onChange: (v: string) => void
}) {
  return (
    <div className="area-tabs" role="group" aria-label={heading}>
      <h2>{heading}</h2>
      {options.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          <strong>{o.label}</strong>
          {o.sub && <span>{o.sub}</span>}
        </button>
      ))}
    </div>
  )
}

/** A number box with big minus and plus buttons, in steps of 1. */
export function Stepper({ label, value, onValue }: { label: string; value: string; onValue: (v: string) => void }) {
  const step = (by: number) => onValue(String(Math.min(100, Math.max(1, Math.round(((Number(value) || 0) + by) * 10) / 10))))
  return (
    <div className="stepper">
      <button type="button" aria-label={`${label}: 1 less`} onClick={() => step(-1)}>−</button>
      <span className="unit"><NumberInput aria-label={label} value={value} onValue={onValue} /><span aria-hidden="true">mm</span></span>
      <button type="button" aria-label={`${label}: 1 more`} onClick={() => step(1)}>+</button>
    </div>
  )
}

export function Message({ ok, text, onClose }: { ok: boolean; text: string; onClose: () => void }) {
  return (
    <div className={`toast ${ok ? 'good' : 'bad'}`} role={ok ? 'status' : 'alert'}>
      <span>{ok ? '✓ ' : ''}{text}</span>
      <button type="button" onClick={onClose}>OK</button>
    </div>
  )
}
