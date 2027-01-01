import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

// In-page confirmation (never a browser popup). Cancel is focused first;
// Escape and a tap on the backdrop cancel. `extra` is an optional middle button.
export function ConfirmDialog(props: {
  title: string
  message: ReactNode
  confirmLabel: string
  tone?: 'danger' | 'primary'
  extra?: { label: string; onClick: () => void }
  onConfirm: () => void
  onCancel: () => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const { onCancel } = props

  useEffect(() => {
    cancelRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="backdrop" onClick={props.onCancel}>
      <div role="alertdialog" aria-modal="true" aria-label={props.title} className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>{props.title}</h2>
        <p>{props.message}</p>
        <div className="row wrap">
          <button ref={cancelRef} onClick={props.onCancel}>Cancel</button>
          {props.extra && <button onClick={props.extra.onClick}>{props.extra.label}</button>}
          <button className={props.tone === 'primary' ? 'primary' : 'danger'} onClick={props.onConfirm}>{props.confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}
