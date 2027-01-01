const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-06-01" -> "Jun 1, 2026". Dates are plain strings, never converted through a time zone.
export function formatDate(iso: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
  if (!m) return iso ?? ''
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`
}

export function todayIso(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

export const formatMiles = (n: number | undefined): string => (n === undefined ? '' : `${n.toLocaleString('en-US')} mi`)

// --- money ---

export const formatCents = (cents: number): string =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

// "89.95", "$1,200", "12" -> cents. Blank -> null (unknown, not zero). Anything else -> NaN.
export function parseDollars(text: string): number | null {
  const t = text.trim().replace(/^\$/, '').replaceAll(',', '')
  if (t === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return Number.NaN
  return Math.round(Number(t) * 100)
}

export const centsToInput = (cents: number | undefined): string => (cents === undefined ? '' : (cents / 100).toFixed(2))

// --- tire tread (32nds of an inch) ---

export type TreadBand = 'good' | 'watch' | 'replace'

export function treadBand(depth32: number): TreadBand {
  if (depth32 >= 6) return 'good'
  if (depth32 >= 4) return 'watch'
  return 'replace'
}

export const TREAD_TEXT: Record<TreadBand, string> = { good: 'Good', watch: 'Watch', replace: 'Replace soon' }
