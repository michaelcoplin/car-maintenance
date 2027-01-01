// The pictures a maintenance type can use. Mirror of ICONS in backend/function/types_cfg.py: keep both in sync.
// The built-in types use the picture with their own key by default; custom types start with the clipboard.
export const ICON_CHOICES: { id: string; label: string }[] = [
  { id: 'tire', label: 'Tire' },
  { id: 'spark_plug', label: 'Spark plug' },
  { id: 'bolt', label: 'Electricity' },
  { id: 'oil_change', label: 'Oil can' },
  { id: 'tire_rotation', label: 'Tire rotation' },
  { id: 'tire_tread', label: 'Tire tread' },
  { id: 'atf', label: 'Gear and fluid' },
  { id: 'rear_diff', label: 'Axle' },
  { id: 'air_filter', label: 'Air filter' },
  { id: 'cabin_air_filter', label: 'Cabin filter' },
  { id: 'battery', label: 'Battery' },
  { id: 'wipers', label: 'Wiper' },
  { id: 'brakes', label: 'Brake disc' },
  { id: 'repair', label: 'Wrench' },
  { id: 'thermometer', label: 'Thermometer' },
  { id: 'bulb', label: 'Light bulb' },
  { id: 'car', label: 'Car' },
  { id: 'clipboard', label: 'Clipboard' },
]

export const ICON_IDS = new Set(ICON_CHOICES.map((c) => c.id))
export const CUSTOM_DEFAULT_ICON = 'clipboard'