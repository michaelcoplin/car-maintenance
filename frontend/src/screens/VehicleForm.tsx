import { useState } from 'react'
import { addVehicle, updateVehicle, type Vehicle } from '../api'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DRIVETRAINS, TRANSMISSIONS } from '../lib/vehicle'

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v))

// Add or edit a vehicle. Year, make and model are required.
export function VehicleForm({ vehicle, onSaved, onCancel }: { vehicle?: Vehicle; onSaved: (v: Vehicle) => void; onCancel: () => void }) {
  const [f, setF] = useState({
    year: str(vehicle?.year), make: str(vehicle?.make), model: str(vehicle?.model), nickname: str(vehicle?.nickname),
    trim: str(vehicle?.trim), color: str(vehicle?.color), vin: str(vehicle?.vin), license_plate: str(vehicle?.license_plate),
    plate_state: str(vehicle?.plate_state), engine: str(vehicle?.engine), transmission: str(vehicle?.transmission),
    drivetrain: str(vehicle?.drivetrain), tire_size: str(vehicle?.tire_size), purchase_date: str(vehicle?.purchase_date),
    purchase_mileage: str(vehicle?.purchase_mileage), current_mileage: str(vehicle?.current_mileage),
    status: vehicle?.status ?? 'active', notes: str(vehicle?.notes),
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmLower, setConfirmLower] = useState(false)
  const set = (name: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((prev) => ({ ...prev, [name]: e.target.value }))

  async function save() {
    setError('')
    setBusy(true)
    try {
      const res = vehicle ? await updateVehicle(vehicle.id, f) : await addVehicle(f)
      onSaved(res.vehicle)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the vehicle.')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const was = vehicle?.current_mileage
    const now = f.current_mileage.trim() === '' ? undefined : Number(f.current_mileage)
    if (was !== undefined && now !== undefined && now < was) setConfirmLower(true)
    else void save()
  }

  return (
    <div className="backdrop" onClick={onCancel}>
      <form role="dialog" aria-modal="true" aria-label={vehicle ? 'Edit vehicle' : 'Add vehicle'} className="dialog wide" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{vehicle ? 'Edit vehicle' : 'Add a vehicle'}</h2>
        <div className="grid2">
          <label>Year<input inputMode="numeric" value={f.year} onChange={set('year')} required /></label>
          <label>Make<input value={f.make} maxLength={60} onChange={set('make')} required /></label>
        </div>
        <label>Model<input value={f.model} maxLength={60} onChange={set('model')} required /></label>
        <label>Nickname (optional)<input value={f.nickname} maxLength={60} onChange={set('nickname')} /></label>
        <div className="grid2">
          <label>Trim<input value={f.trim} maxLength={60} onChange={set('trim')} /></label>
          <label>Color<input value={f.color} maxLength={40} onChange={set('color')} /></label>
        </div>
        <label>Current mileage<input inputMode="numeric" value={f.current_mileage} onChange={set('current_mileage')} /></label>
        <label>VIN<input value={f.vin} maxLength={17} autoCapitalize="characters" onChange={set('vin')} /></label>
        <div className="grid2">
          <label>License plate<input value={f.license_plate} maxLength={12} onChange={set('license_plate')} /></label>
          <label>State<input value={f.plate_state} maxLength={2} autoCapitalize="characters" onChange={set('plate_state')} /></label>
        </div>
        <label>Engine<input value={f.engine} maxLength={60} placeholder="For example 3.5L V6" onChange={set('engine')} /></label>
        <div className="grid2">
          <label>Transmission
            <select value={f.transmission} onChange={set('transmission')}>
              <option value="">Not set</option>
              {TRANSMISSIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label>Drivetrain
            <select value={f.drivetrain} onChange={set('drivetrain')}>
              <option value="">Not set</option>
              {DRIVETRAINS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
        </div>
        <label>Tire size<input value={f.tire_size} maxLength={30} placeholder="For example 235/65R17" onChange={set('tire_size')} /></label>
        <div className="grid2">
          <label>Purchase date<input type="date" value={f.purchase_date} onChange={set('purchase_date')} /></label>
          <label>Mileage at purchase<input inputMode="numeric" value={f.purchase_mileage} onChange={set('purchase_mileage')} /></label>
        </div>
        <label>Status
          <select value={f.status} onChange={set('status')}>
            <option value="active">Active</option>
            <option value="sold">Sold (kept in history)</option>
          </select>
        </label>
        <label>Notes<textarea rows={3} maxLength={2000} value={f.notes} onChange={set('notes')} /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="row">
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving...' : 'Save'}</button>
        </div>
        {confirmLower && (
          <ConfirmDialog
            title="Lower the mileage?"
            message={`This is lower than the ${vehicle?.current_mileage?.toLocaleString('en-US')} miles on file. Only do this to fix a typo.`}
            confirmLabel="Save anyway"
            tone="primary"
            onConfirm={() => { setConfirmLower(false); void save() }}
            onCancel={() => setConfirmLower(false)}
          />
        )}
      </form>
    </div>
  )
}
