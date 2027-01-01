import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Vehicle } from '../api'
import { RecordForm } from './RecordForm'

const api = vi.hoisted(() => ({
  addRecord: vi.fn(),
  updateRecord: vi.fn(),
  uploadInvoice: vi.fn(),
}))
vi.mock('../api', () => api)

const vehicle = { id: 'v1', year: 2020, make: 'Toyota', model: 'Highlander', status: 'active', current_mileage: 52000 } as Vehicle
const saved = { id: 'r1', vehicle_id: 'v1', kind: 'oil_change', date: '2026-06-01', mileage: 52000, invoices: [] }

describe('RecordForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.addRecord.mockResolvedValue({ record: saved, vehicle, warning: '' })
  })

  it('starts at the vehicle mileage and swaps detail fields when the kind changes', async () => {
    render(<RecordForm vehicle={vehicle} onSaved={() => undefined} onCancel={() => undefined} />)
    expect(screen.getByLabelText(/^Mileage/)).toHaveValue('52000')
    expect(screen.getByLabelText(/Oil weight/)).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('What was done'), 'tire_tread')
    expect(screen.queryByLabelText(/Oil weight/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Left front/)).toBeInTheDocument()
  })

  it('sends price in cents and only the filled-in detail fields', async () => {
    const onSaved = vi.fn()
    render(<RecordForm vehicle={vehicle} onSaved={onSaved} onCancel={() => undefined} />)
    await userEvent.type(screen.getByLabelText(/^Work completed/), 'Changed oil and filter')
    await userEvent.type(screen.getByLabelText(/Total price/), '89.95')
    await userEvent.type(screen.getByLabelText(/Oil weight/), '0W-20')
    await userEvent.click(screen.getByRole('button', { name: 'Save record' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [vehicleId, body] = api.addRecord.mock.calls[0]
    expect(vehicleId).toBe('v1')
    expect(body).toMatchObject({ kind: 'oil_change', mileage: '52000', work_completed: 'Changed oil and filter', cost_cents: 8995, oil_weight: '0W-20' })
    expect(body).not.toHaveProperty('quarts')
    expect(body).not.toHaveProperty('parts_cost_cents')
  })

  it('rejects a price with the wrong format before calling the server', async () => {
    render(<RecordForm vehicle={vehicle} onSaved={() => undefined} onCancel={() => undefined} />)
    await userEvent.type(screen.getByLabelText(/^Work completed/), 'x')
    await userEvent.type(screen.getByLabelText(/Total price/), '12.345')
    await userEvent.click(screen.getByRole('button', { name: 'Save record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('dollars and cents')
    expect(api.addRecord).not.toHaveBeenCalled()
  })

  it('keeps the saved record and the failed file when an invoice upload fails', async () => {
    api.uploadInvoice.mockRejectedValue(new Error('boom'))
    const onSaved = vi.fn()
    const { container } = render(<RecordForm vehicle={vehicle} onSaved={onSaved} onCancel={() => undefined} />)
    await userEvent.type(screen.getByLabelText(/^Work completed/), 'x')
    const pdf = new File(['%PDF-1.4'], 'invoice.pdf', { type: 'application/pdf' })
    await userEvent.upload(container.querySelector('input[type=file]')!, pdf)
    await userEvent.click(screen.getByRole('button', { name: 'Save record' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The record was saved, but this file did not upload: invoice.pdf')
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByRole('form', { name: 'Edit record' })).toBeInTheDocument()
    // Saving again updates the same record rather than adding a second one.
    api.updateRecord.mockResolvedValue({ record: saved, vehicle, warning: '' })
    api.uploadInvoice.mockResolvedValue({ record: { ...saved, invoices: [{ id: 'i1', name: 'invoice.pdf', size: 8, content_type: 'application/pdf', key: 'k', uploaded_at: '' }] } })
    await userEvent.click(screen.getByRole('button', { name: 'Save record' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(api.addRecord).toHaveBeenCalledTimes(1)
    expect(api.updateRecord).toHaveBeenCalledWith('v1', 'r1', expect.any(Object))
  })
})
