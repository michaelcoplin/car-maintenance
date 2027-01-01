import { useState } from 'react'
import { addRecord, updateRecord, uploadInvoice, type CarRecord, type Vehicle } from '../api'
import { InvoiceList } from '../components/InvoiceList'
import { KindIcon } from '../components/KindIcon'
import { centsToInput, parseDollars, todayIso } from '../lib/format'
import { MAX_FILES, prepareInvoice } from '../lib/invoiceFile'
import type { Field, KindDef } from '../lib/kinds'
import { useTypes } from '../lib/typesContext'

type Raw = Record<string, string | string[]>

const inputValue = (field: Field, value: unknown): string | string[] => {
  if (field.type === 'multi') return Array.isArray(value) ? (value as string[]) : []
  if (field.type === 'bool') return value === true ? 'yes' : value === false ? 'no' : ''
  return value === undefined || value === null ? '' : String(value)
}

function initialDetails(def: KindDef | undefined, record?: CarRecord): Raw {
  const raw: Raw = {}
  for (const field of def?.fields ?? []) raw[field.name] = inputValue(field, record?.[field.name])
  return raw
}

// Add a service record, or edit one. The detail fields come from the kind (lib/kinds.ts).
export function RecordForm(props: {
  vehicle: Vehicle
  record?: CarRecord
  initialKind?: string
  onSaved: (record: CarRecord, warning: string) => void
  onCancel: () => void
}) {
  const { vehicle, record } = props
  const typeInfo = useTypes()
  const [savedRecord, setSavedRecord] = useState<CarRecord | undefined>(record)
  const [kind, setKind] = useState(record?.kind ?? props.initialKind ?? typeInfo.active[0]?.key ?? '')
  const [date, setDate] = useState(record?.date ?? todayIso())
  const [mileage, setMileage] = useState(String(record?.mileage ?? vehicle.current_mileage ?? ''))
  const [work, setWork] = useState(record?.work_completed ?? '')
  const [cost, setCost] = useState(centsToInput(record?.cost_cents))
  const [parts, setParts] = useState(centsToInput(record?.parts_cost_cents))
  const [labor, setLabor] = useState(centsToInput(record?.labor_cost_cents))
  const [tax, setTax] = useState(centsToInput(record?.tax_cents))
  const [showBreakdown, setShowBreakdown] = useState(!!(record?.parts_cost_cents || record?.labor_cost_cents || record?.tax_cents))
  const [by, setBy] = useState(record?.performed_by ?? '')
  const [notes, setNotes] = useState(record?.notes ?? '')
  const [details, setDetails] = useState<Raw>(() => initialDetails(typeInfo.def(record?.kind ?? props.initialKind ?? typeInfo.active[0]?.key ?? ''), record))
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const def = typeInfo.def(kind)!
  // A record keeps its type even after the type is removed; new records only get the active ones.
  const choices = typeInfo.active.some((t) => t.key === kind) ? typeInfo.active : [...typeInfo.active, ...typeInfo.types.filter((t) => t.key === kind)]
  const attached = savedRecord?.invoices.length ?? 0

  function changeKind(next: string) {
    setKind(next)
    setDetails(initialDetails(typeInfo.def(next), record?.kind === next ? record : undefined))
  }

  const setDetail = (name: string, value: string | string[]) => setDetails((prev) => ({ ...prev, [name]: value }))

  function buildBody(): Record<string, unknown> | string {
    const body: Record<string, unknown> = { kind, date, mileage: mileage.trim(), work_completed: work, performed_by: by, notes }
    for (const [name, text, label] of [['cost_cents', cost, 'price'], ['parts_cost_cents', parts, 'parts price'], ['labor_cost_cents', labor, 'labor price'], ['tax_cents', tax, 'tax']] as const) {
      const cents = parseDollars(text)
      if (Number.isNaN(cents)) return `Enter the ${label} as dollars and cents, like 89.95.`
      if (cents !== null) body[name] = cents
    }
    for (const field of def.fields) {
      const value = details[field.name]
      if (field.type === 'bool') {
        if (value === 'yes') body[field.name] = true
        else if (value === 'no') body[field.name] = false
      } else if (field.type === 'multi') body[field.name] = value
      else if (typeof value === 'string' && value.trim() !== '') body[field.name] = value.trim()
    }
    return body
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const body = buildBody()
    if (typeof body === 'string') return setError(body)
    if (attached + files.length > MAX_FILES) return setError(`A record can have up to ${MAX_FILES} invoices.`)
    setBusy(true)
    try {
      const res = savedRecord
        ? await updateRecord(vehicle.id, savedRecord.id, body)
        : await addRecord(vehicle.id, body)
      let current = res.record
      setSavedRecord(current)
      // The record is saved first; each invoice is then attached to it. A failed file stays in the list to retry.
      const failed: { file: File; reason: string }[] = []
      for (const file of files) {
        try {
          const prepared = await prepareInvoice(file)
          current = (await uploadInvoice(vehicle.id, current.id, prepared.filename, prepared.data)).record
          setSavedRecord(current)
        } catch (err) {
          failed.push({ file, reason: err instanceof Error ? err.message : 'upload failed' })
        }
      }
      setFiles(failed.map((f) => f.file))
      if (failed.length > 0) {
        setError(`The record was saved, but ${failed.length === 1 ? 'this file' : 'these files'} did not upload: ${failed.map((f) => `${f.file.name} (${f.reason})`).join('; ')}. Fix or remove ${failed.length === 1 ? 'it' : 'them'}, then save again.`)
        return
      }
      props.onSaved(current, res.warning)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the record.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card-form" aria-label={savedRecord ? 'Edit record' : 'Add record'}>
      <h2>{savedRecord ? 'Edit record' : 'Add a record'}</h2>
      <label>
        What was done
        <span className="select-row">
          <KindIcon icon={typeInfo.icon(kind)} size={44} />
          <select value={kind} onChange={(e) => changeKind(e.target.value)} disabled={!!savedRecord}>
            {choices.map((k) => <option key={k.key} value={k.key}>{k.label}{k.retired ? ' (removed)' : ''}</option>)}
          </select>
        </span>
      </label>
      <div className="grid2">
        <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>Mileage<input inputMode="numeric" value={mileage} onChange={(e) => setMileage(e.target.value)} required /></label>
      </div>
      <label>
        Work completed{def.workOptional ? ' (optional)' : ''}
        <textarea rows={3} maxLength={2000} value={work} onChange={(e) => setWork(e.target.value)} required={!def.workOptional} />
      </label>

      {def.fields.map((field) => (
        <FieldInput key={`${kind}-${field.name}`} field={field} required={def.required?.includes(field.name) ?? false} value={details[field.name]} onChange={(v) => setDetail(field.name, v)} />
      ))}
      {def.oneOf && <p className="hint">Enter at least one tire's tread depth. A new tire is about 10 or 11, and 4 or less needs attention.</p>}

      <label>
        Total price (optional)
        <input inputMode="decimal" placeholder="0.00" value={cost} onChange={(e) => setCost(e.target.value)} />
      </label>
      <button type="button" className="link" onClick={() => setShowBreakdown(!showBreakdown)}>{showBreakdown ? 'Hide' : 'Add'} parts, labor and tax</button>
      {showBreakdown && (
        <div className="grid3">
          <label>Parts<input inputMode="decimal" value={parts} onChange={(e) => setParts(e.target.value)} /></label>
          <label>Labor<input inputMode="decimal" value={labor} onChange={(e) => setLabor(e.target.value)} /></label>
          <label>Tax<input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} /></label>
        </div>
      )}
      <label>Done by (shop name, or DIY)<input value={by} maxLength={100} onChange={(e) => setBy(e.target.value)} /></label>
      <label>Notes<textarea rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>

      <h3>Invoices</h3>
      {savedRecord && <InvoiceList record={savedRecord} editable onChange={setSavedRecord} />}
      {files.length > 0 && (
        <ul className="doc-list" aria-label="Files to upload">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="doc-item">
              <span className="doc">{f.name}<span className="sub">Will upload when you save</span></span>
              <button type="button" className="danger" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Do not upload ${f.name}`}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      {attached + files.length < MAX_FILES && (
        <label className="file-pick">
          Attach invoices (PDF or photo)
          <input
            type="file"
            multiple
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => {
              setFiles([...files, ...Array.from(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
        </label>
      )}

      {error && <p role="alert" className="error">{error}</p>}
      <div className="row">
        <button type="button" onClick={props.onCancel} disabled={busy}>{savedRecord && !record ? 'Close' : 'Cancel'}</button>
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving...' : 'Save record'}</button>
      </div>
    </form>
  )
}

function FieldInput({ field, required, value, onChange }: { field: Field; required: boolean; value: string | string[]; onChange: (v: string | string[]) => void }) {
  const label = required ? field.label : `${field.label} (optional)`
  if (field.type === 'multi') {
    const chosen = Array.isArray(value) ? value : []
    return (
      <fieldset className="plain">
        <legend>{label}</legend>
        {field.choices?.map((ch) => (
          <label key={ch.value} className="check">
            <input
              type="checkbox"
              checked={chosen.includes(ch.value)}
              onChange={(e) => onChange(e.target.checked ? [...chosen, ch.value] : chosen.filter((v) => v !== ch.value))}
            />
            {ch.label}
          </label>
        ))}
      </fieldset>
    )
  }
  const text = typeof value === 'string' ? value : ''
  if (field.type === 'enum' || field.type === 'bool') {
    const choices = field.type === 'bool' ? [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] : (field.choices ?? [])
    return (
      <label>
        {label}
        <select value={text} onChange={(e) => onChange(e.target.value)} required={required}>
          <option value="">Not recorded</option>
          {choices.map((ch) => <option key={ch.value} value={ch.value}>{ch.label}</option>)}
        </select>
      </label>
    )
  }
  return (
    <label>
      {label}
      <input
        type={field.type === 'date' ? 'date' : 'text'}
        inputMode={field.type === 'int' ? 'numeric' : field.type === 'num' ? 'decimal' : undefined}
        maxLength={field.maxLength}
        placeholder={field.hint}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      />
    </label>
  )
}
