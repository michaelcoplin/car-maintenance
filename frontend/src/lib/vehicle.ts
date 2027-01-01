import type { Vehicle } from '../api'

export const vehicleName = (v: Pick<Vehicle, 'nickname' | 'year' | 'make' | 'model'>): string =>
  v.nickname || `${v.year} ${v.make} ${v.model}`

export const vehicleSubtitle = (v: Vehicle): string =>
  [v.nickname ? `${v.year} ${v.make} ${v.model}` : '', v.trim, v.color].filter(Boolean).join(' · ')

export const TRANSMISSIONS = [
  { value: 'automatic', label: 'Automatic' },
  { value: 'manual', label: 'Manual' },
  { value: 'cvt', label: 'CVT' },
  { value: 'other', label: 'Other' },
]

export const DRIVETRAINS = [
  { value: 'fwd', label: 'Front-wheel drive' },
  { value: 'rwd', label: 'Rear-wheel drive' },
  { value: 'awd', label: 'All-wheel drive' },
  { value: '4wd', label: 'Four-wheel drive' },
]
