import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MaintType, Vehicle } from '../api'
import { BUILTIN_TYPES, makeTypes, TypesContext } from '../lib/typesContext'
import { RecordForm } from './RecordForm'
import { SettingsScreen } from './SettingsScreen'

const api = vi.hoisted(() => ({
  addType: vi.fn(), renameType: vi.fn(), removeType: vi.fn(), restoreType: vi.fn(),
  listUsers: vi.fn(), userAction: vi.fn(), addRecord: vi.fn(), updateRecord: vi.fn(), uploadInvoice: vi.fn(),
}))
vi.mock('../api', () => api)

const custom: MaintType = { key: 'custom_a', label: 'Coolant flush', default_label: 'Coolant flush', builtin: false, retired: false, icon: 'clipboard' }

function renderSettings(types: MaintType[], onTypesChanged = vi.fn()) {
  render(<SettingsScreen me="me@example.com" types={types} onTypesChanged={onTypesChanged} onSignOut={() => undefined} />)
  return onTypesChanged
}

describe('Settings, maintenance types', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listUsers.mockResolvedValue({ users: [], me: 'me@example.com' })
  })

  it('lists every type with Rename and Remove', () => {
    renderSettings([...BUILTIN_TYPES, custom])
    expect(screen.getByRole('button', { name: 'Edit Oil change' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove Coolant flush' })).toBeInTheDocument()
    expect(screen.getByText('Custom type')).toBeInTheDocument()
  })

  it('sorts the types alphabetically, ignoring case, including custom and removed ones', () => {
    const mixed: MaintType[] = [
      ...BUILTIN_TYPES.map((t) => (t.key === 'wipers' ? { ...t, retired: true } : t)),
      { ...custom, label: 'antifreeze check', default_label: 'antifreeze check' },
      { ...custom, key: 'custom_b', label: 'Zebra service', default_label: 'Zebra service', retired: true },
    ]
    renderSettings(mixed)
    const shown = screen.getAllByRole('button', { name: /^Edit / }).map((b) => b.getAttribute('aria-label')!.replace('Edit ', ''))
    const active = shown.slice(0, shown.length - 2)
    expect(active).toEqual([...active].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())))
    expect(active.slice(0, 3)).toEqual(['antifreeze check', 'Battery', 'Brake pads and rotors'])
    expect(shown.slice(-2)).toEqual(['Wiper blades', 'Zebra service'])
  })

  it('adds a type and hands the new list to the app', async () => {
    const changed = renderSettings(BUILTIN_TYPES)
    api.addType.mockResolvedValue({ types: [...BUILTIN_TYPES, custom], removed: '' })
    await userEvent.type(screen.getByLabelText('Name'), 'Coolant flush')
    await userEvent.click(screen.getByRole('button', { name: 'Add type' }))
    await waitFor(() => expect(changed).toHaveBeenCalledWith([...BUILTIN_TYPES, custom]))
    expect(api.addType).toHaveBeenCalledWith('Coolant flush', 'clipboard')
    expect(await screen.findByRole('status')).toHaveTextContent('Coolant flush was added.')
  })

  it('picks a picture for a new type', async () => {
    renderSettings(BUILTIN_TYPES)
    api.addType.mockResolvedValue({ types: [...BUILTIN_TYPES, { ...custom, label: 'Tire purchase', icon: 'tire' }], removed: '' })
    await userEvent.type(screen.getByLabelText('Name'), 'Tire purchase')
    const tire = screen.getAllByRole('radio', { name: 'Tire' })[0]
    expect(tire).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(tire)
    expect(tire).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Add type' }))
    await waitFor(() => expect(api.addType).toHaveBeenCalledWith('Tire purchase', 'tire'))
  })

  it('changes the picture of an existing type, starting from its current one', async () => {
    renderSettings([...BUILTIN_TYPES, { ...custom, label: 'Spark plugs', icon: 'bolt' }])
    api.renameType.mockResolvedValue({ types: BUILTIN_TYPES, removed: '' })
    await userEvent.click(screen.getByRole('button', { name: 'Edit Spark plugs' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit type' })
    expect(within(dialog).getByRole('radio', { name: 'Electricity' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Spark plug' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.renameType).toHaveBeenCalledWith('custom_a', 'Spark plugs', 'spark_plug'))
  })

  it('renames a type', async () => {
    const changed = renderSettings(BUILTIN_TYPES)
    const renamed = BUILTIN_TYPES.map((t) => (t.key === 'atf' ? { ...t, label: 'Transmission service' } : t))
    api.renameType.mockResolvedValue({ types: renamed, removed: '' })
    await userEvent.click(screen.getByRole('button', { name: 'Edit Transmission fluid' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit type' })
    const input = within(dialog).getByLabelText('Name')
    await userEvent.clear(input)
    await userEvent.type(input, 'Transmission service')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(changed).toHaveBeenCalledWith(renamed))
    expect(api.renameType).toHaveBeenCalledWith('atf', 'Transmission service', 'atf')
    expect(screen.queryByRole('dialog', { name: 'Edit type' })).not.toBeInTheDocument()
  })

  it('shows a server error such as a duplicate name and keeps the dialog open', async () => {
    renderSettings(BUILTIN_TYPES)
    api.renameType.mockRejectedValue(new Error("There is already a type named 'Oil change'"))
    await userEvent.click(screen.getByRole('button', { name: 'Edit Battery' }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Edit type' })).getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('There is already a type named')
    expect(screen.getByRole('dialog', { name: 'Edit type' })).toBeInTheDocument()
  })

  it('asks before removing, then lists the removed type with Restore', async () => {
    const changed = renderSettings([...BUILTIN_TYPES, custom])
    const after = BUILTIN_TYPES.map((t) => (t.key === 'wipers' ? { ...t, retired: true } : t))
    api.removeType.mockResolvedValue({ types: after, removed: 'hidden' })
    await userEvent.click(screen.getByRole('button', { name: 'Remove Wiper blades' }))
    expect(api.removeType).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(changed).toHaveBeenCalledWith(after))
    expect(api.removeType).toHaveBeenCalledWith('wipers')
  })

  it('offers Restore for removed types', async () => {
    renderSettings(BUILTIN_TYPES.map((t) => (t.key === 'wipers' ? { ...t, retired: true } : t)))
    api.restoreType.mockResolvedValue({ types: BUILTIN_TYPES, removed: '' })
    expect(screen.getByRole('heading', { name: 'Removed types' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Restore Wiper blades' }))
    expect(api.restoreType).toHaveBeenCalledWith('wipers')
  })
})

describe('RecordForm with managed types', () => {
  const vehicle = { id: 'v1', year: 2020, make: 'Toyota', model: 'Highlander', status: 'active', current_mileage: 1000 } as Vehicle
  const types = [
    ...BUILTIN_TYPES.map((t) => (t.key === 'wipers' ? { ...t, retired: true } : t.key === 'oil_change' ? { ...t, label: 'Oil and filter' } : t)),
    custom,
  ]

  function withTypes(node: React.ReactNode) {
    return <TypesContext.Provider value={makeTypes(types)}>{node}</TypesContext.Provider>
  }

  it('offers renamed and custom types but not removed ones', () => {
    render(withTypes(<RecordForm vehicle={vehicle} onSaved={() => undefined} onCancel={() => undefined} />))
    const options = within(screen.getByLabelText('What was done')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toContain('Oil and filter')
    expect(options).toContain('Coolant flush')
    expect(options).not.toContain('Oil change')
    expect(options).not.toContain('Wiper blades')
  })

  it('uses the first remaining type by default and shows only next-due fields for a custom type', async () => {
    render(withTypes(<RecordForm vehicle={vehicle} onSaved={() => undefined} onCancel={() => undefined} />))
    expect(screen.getByLabelText('What was done')).toHaveValue('oil_change')
    await userEvent.selectOptions(screen.getByLabelText('What was done'), 'custom_a')
    expect(screen.queryByLabelText(/Oil weight/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Next due at/)).toBeInTheDocument()
  })

  it('still shows the type of an existing record whose type was removed', () => {
    const record = { id: 'r1', vehicle_id: 'v1', kind: 'wipers', date: '2026-01-01', mileage: 1, work_completed: 'x', positions: ['driver'], invoices: [] }
    render(withTypes(<RecordForm vehicle={vehicle} record={record} onSaved={() => undefined} onCancel={() => undefined} />))
    expect(screen.getByLabelText('What was done')).toHaveValue('wipers')
    expect(screen.getByText('Wiper blades (removed)')).toBeInTheDocument()
  })
})
