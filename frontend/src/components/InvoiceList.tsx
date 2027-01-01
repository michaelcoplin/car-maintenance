import { useState } from 'react'
import { invoiceUrl, removeInvoice, type CarRecord, type Invoice } from '../api'
import { ConfirmDialog } from './ConfirmDialog'
import { IconPaperclip } from './Icons'

const sizeText = (bytes: number) => (bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`)

// The files attached to a record. "View" fetches a 5-minute link and offers it as a normal link
// (not a pop-up, which iPhone Safari blocks after an async call).
export function InvoiceList({ record, editable, onChange }: { record: CarRecord; editable: boolean; onChange: (r: CarRecord) => void }) {
  const [link, setLink] = useState<{ name: string; url: string } | null>(null)
  const [removing, setRemoving] = useState<Invoice | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (record.invoices.length === 0) return <p className="hint">No invoices attached.</p>

  async function view(inv: Invoice) {
    setError('')
    setBusy(true)
    try {
      const res = await invoiceUrl(record.vehicle_id, record.id, inv.id)
      setLink({ name: inv.name, url: res.url })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the file.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!removing) return
    const inv = removing
    setRemoving(null)
    setError('')
    setBusy(true)
    try {
      onChange((await removeInvoice(record.vehicle_id, record.id, inv.id)).record)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the file.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ul className="doc-list">
        {record.invoices.map((inv) => (
          <li key={inv.id} className="doc-item">
            <button type="button" className="doc" disabled={busy} onClick={() => void view(inv)} aria-label={`View ${inv.name}`}>
              <span className="doc-name"><IconPaperclip /> {inv.name}</span>
              <span className="sub">{sizeText(inv.size)}</span>
            </button>
            {editable && (
              <button type="button" className="danger" disabled={busy} onClick={() => setRemoving(inv)} aria-label={`Remove ${inv.name}`}>Remove</button>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="error">{error}</p>}
      {link && (
        <div className="backdrop" onClick={() => setLink(null)}>
          <div role="dialog" aria-modal="true" aria-label="Open invoice" className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>{link.name}</h2>
            <p className="hint">This link works for 5 minutes.</p>
            <div className="row">
              <button type="button" onClick={() => setLink(null)}>Close</button>
              <a className="button primary" href={link.url} target="_blank" rel="noopener noreferrer" onClick={() => setLink(null)}>Open</a>
            </div>
          </div>
        </div>
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this invoice?"
          message={`${removing.name} will be detached from this record. The file is kept in storage and can be recovered.`}
          confirmLabel="Remove"
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </>
  )
}
