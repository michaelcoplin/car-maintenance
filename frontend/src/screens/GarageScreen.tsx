import { useState } from 'react'
import type { Vehicle } from '../api'
import { IconChevron } from '../components/Icons'
import { formatCents, formatDate, formatMiles } from '../lib/format'
import { vehicleName, vehicleSubtitle } from '../lib/vehicle'
import { VehicleForm } from './VehicleForm'

export function GarageScreen({ vehicles, onOpen, onChanged }: { vehicles: Vehicle[]; onOpen: (id: string) => void; onChanged: () => void }) {
  const [showSold, setShowSold] = useState(false)
  const [adding, setAdding] = useState(false)
  const active = vehicles.filter((v) => v.status !== 'sold')
  const sold = vehicles.filter((v) => v.status === 'sold')
  const shown = showSold ? vehicles : active

  return (
    <section className="screen">
      <div className="head-row">
        <h1>Garage</h1>
        <button type="button" className="primary" onClick={() => setAdding(true)}>Add vehicle</button>
      </div>
      {vehicles.length === 0 && <p className="hint">No vehicles yet. Add your first one to start keeping its service history.</p>}
      <ul className="list">
        {shown.map((v) => (
          <li key={v.id}>
            <button type="button" className="entry" onClick={() => onOpen(v.id)} aria-label={`Open ${vehicleName(v)}`}>
              <span className="entry-top">
                <strong>{vehicleName(v)}</strong>
                {v.status === 'sold' && <span className="pill">Sold</span>}
                <span className="chev"><IconChevron /></span>
              </span>
              {vehicleSubtitle(v) && <span className="sub">{vehicleSubtitle(v)}</span>}
              {v.vin && <span className="sub vin">VIN {v.vin}</span>}
              <span className="entry-values">
                {v.current_mileage !== undefined && <span className="pill">{formatMiles(v.current_mileage)}</span>}
                <span className="pill">{v.record_count ?? 0} record{v.record_count === 1 ? '' : 's'}</span>
                {!!v.total_cost_cents && <span className="pill">{formatCents(v.total_cost_cents)} spent</span>}
              </span>
              {v.last_record_date && <span className="sub">Last service {formatDate(v.last_record_date)} at {formatMiles(v.last_record_mileage)}</span>}
            </button>
          </li>
        ))}
      </ul>
      {sold.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={showSold} onChange={(e) => setShowSold(e.target.checked)} />
          Show sold vehicles ({sold.length})
        </label>
      )}
      {adding && (
        <VehicleForm
          onCancel={() => setAdding(false)}
          onSaved={(v) => { setAdding(false); onChanged(); onOpen(v.id) }}
        />
      )}
    </section>
  )
}
