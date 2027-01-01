// The record kinds and their detail fields. Mirror of backend/function/kinds.py: keep both in sync
// (snake_case names, same choices). The record form is generated from this list.

export type Choice = { value: string; label: string }
export type FieldType = 'text' | 'enum' | 'int' | 'num' | 'bool' | 'date' | 'multi'
export type Field = { name: string; label: string; type: FieldType; choices?: Choice[]; hint?: string; maxLength?: number }
export type KindDef = {
  key: string
  label: string
  fields: Field[]
  workOptional?: boolean
  required?: string[]
  oneOf?: string[]
}

const c = (...pairs: [string, string][]): Choice[] => pairs.map(([value, label]) => ({ value, label }))

const NEXT_DUE: Field[] = [
  { name: 'next_due_mileage', label: 'Next due at (miles)', type: 'int' },
  { name: 'next_due_date', label: 'Next due by (date)', type: 'date' },
]

export const KINDS: KindDef[] = [
  {
    key: 'oil_change',
    label: 'Oil change',
    fields: [
      { name: 'oil_type', label: 'Oil type', type: 'enum', choices: c(['conventional', 'Conventional'], ['synthetic_blend', 'Synthetic blend'], ['full_synthetic', 'Full synthetic']) },
      { name: 'oil_weight', label: 'Oil weight', type: 'text', hint: 'For example 0W-20', maxLength: 20 },
      { name: 'quarts', label: 'Quarts', type: 'num' },
      { name: 'filter_brand_part', label: 'Filter brand / part number', type: 'text', maxLength: 100 },
      ...NEXT_DUE,
    ],
  },
  {
    key: 'tire_rotation',
    label: 'Tire rotation',
    fields: [
      { name: 'pattern', label: 'Pattern', type: 'enum', choices: c(['front_to_back', 'Front to back'], ['x_pattern', 'X pattern'], ['rearward_cross', 'Rearward cross'], ['side_to_side', 'Side to side'], ['other', 'Other']) },
      { name: 'balanced', label: 'Tires balanced', type: 'bool' },
      ...NEXT_DUE,
    ],
  },
  {
    key: 'tire_tread',
    label: 'Tire tread',
    workOptional: true,
    oneOf: ['lf', 'rf', 'lr', 'rr'],
    fields: [
      { name: 'lf', label: 'Left front (32nds)', type: 'num' },
      { name: 'rf', label: 'Right front (32nds)', type: 'num' },
      { name: 'lr', label: 'Left rear (32nds)', type: 'num' },
      { name: 'rr', label: 'Right rear (32nds)', type: 'num' },
      { name: 'spare', label: 'Spare (32nds)', type: 'num' },
    ],
  },
  {
    key: 'atf',
    label: 'Transmission fluid',
    fields: [
      { name: 'fluid_type', label: 'Fluid type', type: 'text', hint: 'For example Toyota WS or Dexron VI', maxLength: 100 },
      { name: 'method', label: 'Method', type: 'enum', choices: c(['drain_and_fill', 'Drain and fill'], ['flush', 'Flush'], ['pan_drop_and_filter', 'Pan drop and filter']) },
      { name: 'quarts', label: 'Quarts', type: 'num' },
      ...NEXT_DUE,
    ],
  },
  {
    key: 'rear_diff',
    label: 'Rear differential fluid',
    fields: [
      { name: 'fluid_type', label: 'Fluid type', type: 'text', hint: 'For example 75W-90', maxLength: 100 },
      { name: 'amount', label: 'Amount', type: 'num' },
      { name: 'unit', label: 'Unit', type: 'enum', choices: c(['quarts', 'Quarts'], ['ounces', 'Ounces']) },
      ...NEXT_DUE,
    ],
  },
  {
    key: 'air_filter',
    label: 'Engine air filter',
    fields: [{ name: 'brand_part', label: 'Brand / part number', type: 'text', maxLength: 100 }, ...NEXT_DUE],
  },
  {
    key: 'cabin_air_filter',
    label: 'Cabin air filter',
    fields: [{ name: 'brand_part', label: 'Brand / part number', type: 'text', maxLength: 100 }, ...NEXT_DUE],
  },
  {
    key: 'battery',
    label: 'Battery',
    fields: [
      { name: 'brand', label: 'Brand', type: 'text', maxLength: 100 },
      { name: 'group_size', label: 'Group size', type: 'text', maxLength: 20 },
      { name: 'cca', label: 'Cold cranking amps', type: 'int' },
      { name: 'position', label: 'Which battery', type: 'enum', choices: c(['main', 'Main'], ['auxiliary', 'Auxiliary'], ['other', 'Other']) },
      { name: 'warranty_months', label: 'Warranty (months)', type: 'int' },
      { name: 'purchase_source', label: 'Bought from', type: 'text', maxLength: 100 },
    ],
  },
  {
    key: 'wipers',
    label: 'Wiper blades',
    required: ['positions'],
    fields: [
      { name: 'positions', label: 'Replaced', type: 'multi', choices: c(['driver', 'Driver side'], ['passenger', 'Passenger side'], ['rear', 'Rear']) },
      { name: 'brand', label: 'Brand', type: 'text', maxLength: 100 },
      { name: 'size_driver_in', label: 'Driver size (inches)', type: 'num' },
      { name: 'size_passenger_in', label: 'Passenger size (inches)', type: 'num' },
      { name: 'size_rear_in', label: 'Rear size (inches)', type: 'num' },
    ],
  },
  {
    key: 'brakes',
    label: 'Brake pads and rotors',
    required: ['axle'],
    fields: [
      { name: 'axle', label: 'Axle', type: 'enum', choices: c(['front', 'Front'], ['rear', 'Rear'], ['both', 'Both']) },
      { name: 'pads', label: 'Pads', type: 'enum', choices: c(['replaced', 'Replaced'], ['inspected', 'Inspected'], ['none', 'Not touched']) },
      { name: 'rotors', label: 'Rotors', type: 'enum', choices: c(['replaced', 'Replaced'], ['resurfaced', 'Resurfaced'], ['inspected', 'Inspected'], ['none', 'Not touched']) },
      { name: 'pad_thickness_before_mm', label: 'Pad thickness before (mm)', type: 'num' },
      { name: 'pad_thickness_after_mm', label: 'Pad thickness after (mm)', type: 'num' },
      { name: 'brake_fluid_flushed', label: 'Brake fluid flushed', type: 'bool' },
      { name: 'parts_brand', label: 'Parts brand', type: 'text', maxLength: 100 },
    ],
  },
  {
    key: 'repair',
    label: 'Repair',
    required: ['title'],
    fields: [
      { name: 'title', label: 'What was repaired', type: 'text', hint: 'For example Replaced alternator', maxLength: 100 },
      { name: 'category', label: 'Category', type: 'enum', choices: c(['engine', 'Engine'], ['transmission', 'Transmission'], ['brakes', 'Brakes'], ['suspension', 'Suspension'], ['electrical', 'Electrical'], ['cooling', 'Cooling'], ['exhaust', 'Exhaust'], ['body', 'Body'], ['other', 'Other']) },
      { name: 'warranty_months', label: 'Warranty (months)', type: 'int' },
      { name: 'covered_by_warranty', label: 'Covered by warranty', type: 'bool' },
    ],
  },
]

// A custom type has the common record fields plus the optional next-due fields.
export const genericDef = (key: string, label: string): KindDef => ({ key, label, fields: NEXT_DUE })

export const kindDef = (key: string): KindDef | undefined => KINDS.find((k) => k.key === key)
export const kindLabel = (key: string): string => kindDef(key)?.label ?? key

// What a saved value looks like on screen.
export function showValue(field: Field, value: unknown): string {
  if (value === undefined || value === null || value === '') return ''
  if (field.type === 'bool') return value ? 'Yes' : 'No'
  if (field.type === 'multi' && Array.isArray(value)) {
    return value.map((v) => field.choices?.find((ch) => ch.value === v)?.label ?? String(v)).join(', ')
  }
  if (field.type === 'enum') return field.choices?.find((ch) => ch.value === value)?.label ?? String(value)
  return String(value)
}
