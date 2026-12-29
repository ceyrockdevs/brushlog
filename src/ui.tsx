import { useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { cleanNumber } from './entry'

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

export function Message({ ok, text, onClose }: { ok: boolean; text: string; onClose: () => void }) {
  return (
    <div className={`toast ${ok ? 'good' : 'bad'}`} role={ok ? 'status' : 'alert'}>
      <span>{ok ? '✓ ' : ''}{text}</span>
      <button type="button" onClick={onClose}>OK</button>
    </div>
  )
}
