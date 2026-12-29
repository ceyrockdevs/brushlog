import type { Status } from './model'

const LABEL = { ok: '✓ OK', warn: '▲ Low', replace: '✕ Replace' }
export default function StatusTag({ status }: { status: Status }) {
  return <span className={`tag ${status}`}>{LABEL[status]}</span>
}
