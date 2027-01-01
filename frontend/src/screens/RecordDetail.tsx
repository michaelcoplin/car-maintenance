import { useState } from 'react'
import { deleteRecord, type CarRecord } from '../api'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { InvoiceList } from '../components/InvoiceList'
import { KindIcon } from '../components/KindIcon'
import { formatCents, formatDate, formatMiles, TREAD_TEXT, treadBand } from '../lib/format'
import { showValue } from '../lib/kinds'
import { useTypes } from '../lib/typesContext'

const TREAD_FIELDS = ['lf', 'rf', 'lr', 'rr', 'spare']

export function RecordDetail(props: { record: CarRecord; onEdit: () => void; onDeleted: () => void; onChange: (r: CarRecord) => void; onBack: () => void }) {
  const { record } = props
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const { label: kindLabel, def: kindDef, icon: iconOf } = useTypes()
  const def = kindDef(record.kind)

  async function remove() {
    setConfirming(false)
    try {
      await deleteRecord(record.vehicle_id, record.id)
      props.onDeleted()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the record.')
    }
  }

  const money: [string, number | undefined][] = [
    ['Total price', record.cost_cents], ['Parts', record.parts_cost_cents], ['Labor', record.labor_cost_cents], ['Tax', record.tax_cents],
  ]

  return (
    <section className="screen">
      <button type="button" className="back" onClick={props.onBack}>Back</button>
      <h1 className="with-icon"><KindIcon icon={iconOf(record.kind)} size={40} />{record.kind === 'repair' && record.title ? `Repair: ${String(record.title)}` : kindLabel(record.kind)}</h1>
      <dl className="facts">
        <dt>Date</dt><dd>{formatDate(record.date)}</dd>
        <dt>Mileage</dt><dd>{formatMiles(record.mileage)}</dd>
        {record.work_completed && <><dt>Work completed</dt><dd className="pre">{record.work_completed}</dd></>}
        {money.map(([label, cents]) => cents !== undefined && <FactRow key={label} label={label} value={formatCents(cents)} />)}
        {record.cost_cents === undefined && <FactRow label="Total price" value="Not recorded" />}
        {record.performed_by && <FactRow label="Done by" value={record.performed_by} />}
        {def?.fields.map((field) => {
          const value = record[field.name]
          if (record.kind === 'repair' && field.name === 'title') return null
          const text = showValue(field, value)
          if (!text) return null
          if (record.kind === 'tire_tread' && TREAD_FIELDS.includes(field.name)) {
            const band = treadBand(Number(value))
            return <FactRow key={field.name} label={field.label} value={<>{text}/32 <span className={`pill tread-${band}`}>{TREAD_TEXT[band]}</span></>} />
          }
          return <FactRow key={field.name} label={field.label} value={text} />
        })}
        {record.notes && <><dt>Notes</dt><dd className="pre">{record.notes}</dd></>}
      </dl>
      <h2>Invoices</h2>
      <InvoiceList record={record} editable={false} onChange={props.onChange} />
      {error && <p role="alert" className="error">{error}</p>}
      <div className="row">
        <button type="button" onClick={props.onEdit}>Edit</button>
        <button type="button" className="danger" onClick={() => setConfirming(true)}>Delete</button>
      </div>
      {confirming && (
        <ConfirmDialog
          title="Delete this record?"
          message={`This ${kindLabel(record.kind).toLowerCase()} record from ${formatDate(record.date)} will be deleted.${record.invoices.length ? ' Its invoice files stay in storage and can be recovered.' : ''}`}
          confirmLabel="Delete"
          onConfirm={() => void remove()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  )
}

function FactRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  )
}
