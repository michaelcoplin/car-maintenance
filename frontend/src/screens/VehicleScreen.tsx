import { useCallback, useEffect, useState } from 'react'
import { deleteVehicle, listRecords, loadCosts, updateVehicle, type CarRecord, type Costs, type LastDone, type Vehicle } from '../api'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { KindIcon } from '../components/KindIcon'
import { IconBack, IconChevron, IconPaperclip } from '../components/Icons'
import { formatCents, formatDate, formatMiles } from '../lib/format'
import { useTypes } from '../lib/typesContext'
import { vehicleName, vehicleSubtitle } from '../lib/vehicle'
import { RecordDetail } from './RecordDetail'
import { RecordForm } from './RecordForm'
import { VehicleForm } from './VehicleForm'

type View = { name: 'history' } | { name: 'costs' } | { name: 'form'; record?: CarRecord } | { name: 'detail'; id: string }

export function VehicleScreen({ vehicleId, onBack, onChanged }: { vehicleId: string; onBack: () => void; onChanged: () => void }) {
  const { types, label: kindLabel, icon: iconOf } = useTypes()
  const [vehicle, setVehicle] = useState<Vehicle | null>(null)
  const [records, setRecords] = useState<CarRecord[]>([])
  const [lastDone, setLastDone] = useState<LastDone>({})
  const [view, setView] = useState<View>({ name: 'history' })
  const [filter, setFilter] = useState('')
  const [editing, setEditing] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await listRecords(vehicleId)
      setVehicle(res.vehicle)
      setRecords(res.records)
      setLastDone(res.last_done)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this vehicle.')
    }
  }, [vehicleId])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const refresh = () => { void load(); onChanged() }

  async function markSold() {
    if (!vehicle) return
    setRemoving(false)
    try {
      await updateVehicle(vehicle.id, { ...vehicle, status: 'sold' })
      refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the vehicle.')
    }
  }

  async function removeVehicle() {
    if (!vehicle) return
    setRemoving(false)
    try {
      await deleteVehicle(vehicle.id, records.length)
      onChanged()
      onBack()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the vehicle.')
    }
  }

  if (!vehicle) {
    return (
      <section className="screen">
        <button type="button" className="back" onClick={onBack}><IconBack /> Garage</button>
        {error ? <p role="alert" className="error banner">{error}</p> : <p className="hint">Loading...</p>}
      </section>
    )
  }

  if (view.name === 'form') {
    return (
      <section className="screen">
        <RecordForm
          vehicle={vehicle}
          record={view.record}
          onCancel={() => { setView({ name: 'history' }); refresh() }}
          onSaved={(_, warning) => { setNotice(warning); setView({ name: 'history' }); refresh() }}
        />
      </section>
    )
  }

  if (view.name === 'detail') {
    const record = records.find((r) => r.id === view.id)
    if (record) {
      return (
        <RecordDetail
          record={record}
          onBack={() => setView({ name: 'history' })}
          onEdit={() => setView({ name: 'form', record })}
          onDeleted={() => { setView({ name: 'history' }); refresh() }}
          onChange={(r) => setRecords(records.map((x) => (x.id === r.id ? r : x)))}
        />
      )
    }
  }

  const shown = filter ? records.filter((r) => r.kind === filter) : records
  const doneKinds = types.filter((k) => lastDone[k.key])

  return (
    <section className="screen">
      <button type="button" className="back" onClick={onBack}><IconBack /> Garage</button>
      <div className="head-row">
        <div>
          <h1>{vehicleName(vehicle)}</h1>
          {vehicleSubtitle(vehicle) && <p className="hint">{vehicleSubtitle(vehicle)}</p>}
          <p className="hint">
            {vehicle.current_mileage !== undefined ? formatMiles(vehicle.current_mileage) : 'Mileage not set'}
            {vehicle.status === 'sold' ? ' · Sold' : ''}
          </p>
        </div>
      </div>
      <div className="row wrap">
        <button type="button" onClick={() => setEditing(true)}>Edit vehicle</button>
        <button type="button" className="danger" onClick={() => setRemoving(true)}>Remove vehicle</button>
      </div>
      {error && <p role="alert" className="error banner">{error}</p>}
      {notice && <p role="status" className="warn banner-warn">{notice}</p>}

      <div className="segmented" role="tablist" aria-label="Vehicle views">
        <button role="tab" aria-selected={view.name === 'history'} className={view.name === 'history' ? 'seg on' : 'seg'} onClick={() => setView({ name: 'history' })}>History</button>
        <button role="tab" aria-selected={view.name === 'costs'} className={view.name === 'costs' ? 'seg on' : 'seg'} onClick={() => setView({ name: 'costs' })}>Costs</button>
      </div>

      {view.name === 'costs' ? (
        <CostsView vehicleId={vehicle.id} />
      ) : (
        <>
          {doneKinds.length > 0 && (
            <div className="info-card">
              <h2>Last done</h2>
              <table className="last-done">
                <tbody>
                  {doneKinds.map((k) => {
                    const d = lastDone[k.key]
                    const since = vehicle.current_mileage !== undefined ? vehicle.current_mileage - d.mileage : undefined
                    return (
                      <tr key={k.key}>
                        <th scope="row"><span className="with-icon"><KindIcon icon={k.icon} size={28} />{k.label}</span></th>
                        <td>{formatDate(d.date)}<span className="sub">{formatMiles(d.mileage)}{since !== undefined && since >= 0 ? ` · ${since.toLocaleString('en-US')} mi ago` : ''}</span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="head-row">
            <h2>Records</h2>
            <button type="button" className="primary" onClick={() => { setNotice(''); setView({ name: 'form' }) }}>Add record</button>
          </div>
          <label>
            Show
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All records</option>
              {types.map((k) => <option key={k.key} value={k.key}>{k.label}{k.retired ? ' (removed)' : ''}</option>)}
            </select>
          </label>
          {shown.length === 0 && <p className="hint">{records.length === 0 ? 'No records yet. Add the first one.' : 'No records of that kind.'}</p>}
          <ul className="list">
            {shown.map((r) => (
              <li key={r.id}>
                <button type="button" className="entry" onClick={() => setView({ name: 'detail', id: r.id })}>
                  <span className="entry-top">
                    <KindIcon icon={iconOf(r.kind)} size={32} />
                    <strong>{r.kind === 'repair' && r.title ? `Repair: ${String(r.title)}` : kindLabel(r.kind)}</strong>
                    <span className="chev"><IconChevron /></span>
                  </span>
                  <span className="entry-values">
                    <span className="pill">{formatDate(r.date)}</span>
                    <span className="pill">{formatMiles(r.mileage)}</span>
                    {r.cost_cents !== undefined && <span className="pill">{formatCents(r.cost_cents)}</span>}
                    {r.invoices.length > 0 && <span className="pill"><IconPaperclip /> {r.invoices.length}</span>}
                  </span>
                  {r.work_completed && <span className="entry-notes">{r.work_completed}</span>}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {editing && (
        <VehicleForm vehicle={vehicle} onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); refresh() }} />
      )}
      {removing && (
        <ConfirmDialog
          title="Remove this vehicle?"
          message={`${vehicleName(vehicle)} and its ${records.length} service record${records.length === 1 ? '' : 's'}${records.reduce((n, r) => n + r.invoices.length, 0) ? ` (with ${records.reduce((n, r) => n + r.invoices.length, 0)} invoice file${records.reduce((n, r) => n + r.invoices.length, 0) === 1 ? '' : 's'})` : ''} will be removed from the app. To keep the history, mark it as sold instead.`}
          confirmLabel="Remove everything"
          extra={vehicle.status === 'sold' ? undefined : { label: 'Mark as sold', onClick: () => void markSold() }}
          onConfirm={() => void removeVehicle()}
          onCancel={() => setRemoving(false)}
        />
      )}
    </section>
  )
}

function CostsView({ vehicleId }: { vehicleId: string }) {
  const { label: kindLabel, icon: iconOf } = useTypes()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [costs, setCosts] = useState<Costs | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    loadCosts(vehicleId, from || undefined, to || undefined)
      .then((res) => { if (live) { setCosts(res.costs); setError('') } })
      .catch((err) => live && setError(err instanceof Error ? err.message : 'Could not load the costs.'))
    return () => { live = false }
  }, [vehicleId, from, to])

  return (
    <div className="screen">
      <div className="grid2">
        <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {!costs && !error && <p className="hint">Loading...</p>}
      {costs && (
        <>
          <div className="info-card">
            <h2>Total spent</h2>
            <p className="big">{formatCents(costs.total_cents)}</p>
            <p className="hint">
              {costs.priced_count} record{costs.priced_count === 1 ? '' : 's'} with a price
              {costs.unpriced_count > 0 ? `, and ${costs.unpriced_count} with no price recorded` : ''}.
            </p>
          </div>
          {Object.keys(costs.by_year).length > 0 && (
            <div className="info-card">
              <h2>By year</h2>
              <table className="last-done"><tbody>
                {Object.entries(costs.by_year).map(([year, cents]) => <tr key={year}><th scope="row">{year}</th><td>{formatCents(cents)}</td></tr>)}
              </tbody></table>
            </div>
          )}
          {Object.keys(costs.by_kind).length > 0 && (
            <div className="info-card">
              <h2>By type of work</h2>
              <table className="last-done"><tbody>
                {Object.entries(costs.by_kind).sort((a, b) => b[1] - a[1]).map(([kind, cents]) => <tr key={kind}><th scope="row"><span className="with-icon"><KindIcon icon={iconOf(kind)} size={24} />{kindLabel(kind)}</span></th><td>{formatCents(cents)}</td></tr>)}
              </tbody></table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
