import { getIdToken, signOut } from './lib/auth'

const base = ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').replace(/\/$/, '')

export class SessionExpiredError extends Error {}

async function call<T>(path: string, method: 'GET' | 'POST', body?: unknown): Promise<T> {
  const token = await getIdToken()
  if (!token) throw new SessionExpiredError()
  let res: Response
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.')
  }
  if (res.status === 401 || res.status === 403) {
    signOut()
    throw new SessionExpiredError()
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Try again.')
  return data as T
}

export type Vehicle = {
  id: string
  year: number
  make: string
  model: string
  nickname?: string
  trim?: string
  vin?: string
  license_plate?: string
  plate_state?: string
  color?: string
  engine?: string
  transmission?: string
  drivetrain?: string
  tire_size?: string
  purchase_date?: string
  purchase_mileage?: number
  current_mileage?: number
  status: 'active' | 'sold'
  notes?: string
  record_count?: number
  total_cost_cents?: number
  last_record_date?: string
  last_record_mileage?: number
}

export type Invoice = { id: string; name: string; content_type: string; size: number; key: string; uploaded_at: string }

export type CarRecord = {
  id: string
  vehicle_id: string
  kind: string
  date: string
  mileage: number
  work_completed?: string
  cost_cents?: number
  parts_cost_cents?: number
  labor_cost_cents?: number
  tax_cents?: number
  performed_by?: string
  notes?: string
  invoices: Invoice[]
  [detail: string]: unknown
}

export type LastDone = Record<string, { id: string; date: string; mileage: number }>
export type Costs = {
  total_cents: number
  priced_count: number
  unpriced_count: number
  by_year: Record<string, number>
  by_kind: Record<string, number>
}
export type MaintType = { key: string; label: string; default_label: string; builtin: boolean; retired: boolean; icon: string }
export type AppUser = { email: string; status: string; created: string }

const cars = <T>(body: Record<string, unknown>) => call<T>('/api/cars', 'POST', body)

export const loadVehicles = () => call<{ vehicles: Vehicle[]; types: MaintType[]; me: string }>('/api/cars', 'GET')
export const addVehicle = (fields: Record<string, unknown>) => cars<{ vehicle: Vehicle }>({ action: 'add_vehicle', ...fields })
export const updateVehicle = (vehicleId: string, fields: Record<string, unknown>) =>
  cars<{ vehicle: Vehicle }>({ action: 'update_vehicle', vehicle_id: vehicleId, ...fields })
export const deleteVehicle = (vehicleId: string, recordCount: number) =>
  cars<{ deleted: boolean; records_deleted: number }>({ action: 'delete_vehicle', vehicle_id: vehicleId, confirm_record_count: recordCount })
export const listRecords = (vehicleId: string) =>
  cars<{ vehicle: Vehicle; records: CarRecord[]; last_done: LastDone }>({ action: 'list_records', vehicle_id: vehicleId })
export const addRecord = (vehicleId: string, fields: Record<string, unknown>) =>
  cars<{ record: CarRecord; vehicle: Vehicle; warning: string }>({ action: 'add_record', vehicle_id: vehicleId, ...fields })
export const updateRecord = (vehicleId: string, recordId: string, fields: Record<string, unknown>) =>
  cars<{ record: CarRecord; vehicle: Vehicle; warning: string }>({ action: 'update_record', vehicle_id: vehicleId, record_id: recordId, ...fields })
export const deleteRecord = (vehicleId: string, recordId: string) =>
  cars<{ deleted: boolean }>({ action: 'delete_record', vehicle_id: vehicleId, record_id: recordId })
export const uploadInvoice = (vehicleId: string, recordId: string, filename: string, data: string) =>
  cars<{ record: CarRecord }>({ action: 'upload_invoice', vehicle_id: vehicleId, record_id: recordId, filename, data_base64: data })
export const invoiceUrl = (vehicleId: string, recordId: string, invoiceId: string) =>
  cars<{ url: string }>({ action: 'get_invoice_url', vehicle_id: vehicleId, record_id: recordId, invoice_id: invoiceId })
export const removeInvoice = (vehicleId: string, recordId: string, invoiceId: string) =>
  cars<{ record: CarRecord }>({ action: 'remove_invoice', vehicle_id: vehicleId, record_id: recordId, invoice_id: invoiceId })
export const loadCosts = (vehicleId: string, from?: string, to?: string) =>
  cars<{ costs: Costs }>({ action: 'costs', vehicle_id: vehicleId, from, to })

export type TypesReply = { types: MaintType[]; removed: '' | 'deleted' | 'hidden' }
export const addType = (label: string, icon?: string) => cars<TypesReply>({ action: 'add_type', label, icon })
export const renameType = (key: string, label: string, icon?: string) => cars<TypesReply>({ action: 'rename_type', key, label, icon })
export const removeType = (key: string) => cars<TypesReply>({ action: 'remove_type', key })
export const restoreType = (key: string) => cars<TypesReply>({ action: 'restore_type', key })

export type UserAction = { action: 'create'; email: string } | { action: 'delete'; email: string } | { action: 'reset_password'; email: string }
export const listUsers = () => call<{ users: AppUser[]; me: string }>('/api/users', 'GET')
export const userAction = (body: UserAction) => call<{ users: AppUser[]; me: string }>('/api/users', 'POST', body)
