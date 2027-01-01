import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Vehicle } from '../api'
import { GarageScreen } from './GarageScreen'

const base = { year: 2020, make: 'Toyota', model: 'Highlander', status: 'active' } as const

describe('Garage', () => {
  it('shows each vehicle VIN on its card, and nothing when there is none', () => {
    const vehicles: Vehicle[] = [
      { ...base, id: 'a', vin: '1HGCM82633A004352' },
      { ...base, id: 'b', nickname: 'Truck' },
    ]
    render(<GarageScreen vehicles={vehicles} onOpen={() => undefined} onChanged={() => undefined} />)
    expect(screen.getByText('VIN 1HGCM82633A004352')).toBeInTheDocument()
    expect(screen.getAllByText(/^VIN /)).toHaveLength(1)
  })
})
