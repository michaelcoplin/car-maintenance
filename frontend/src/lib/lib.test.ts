import { describe, expect, it } from 'vitest'
import { centsToInput, formatCents, formatDate, parseDollars, todayIso, treadBand } from './format'
import { fitSize, toBase64 } from './invoiceFile'
import { KINDS, kindLabel, showValue } from './kinds'
import { vehicleName } from './vehicle'

describe('format', () => {
  it('formats dates without a time zone shift', () => {
    expect(formatDate('2026-06-01')).toBe('Jun 1, 2026')
    expect(formatDate('2026-12-31')).toBe('Dec 31, 2026')
    expect(formatDate('')).toBe('')
  })

  it('builds today as a local YYYY-MM-DD', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('parses dollars to cents; blank is unknown, junk is NaN', () => {
    expect(parseDollars('89.95')).toBe(8995)
    expect(parseDollars('$1,200')).toBe(120000)
    expect(parseDollars('12')).toBe(1200)
    expect(parseDollars('0')).toBe(0)
    expect(parseDollars('  ')).toBeNull()
    expect(parseDollars('1.234')).toBeNaN()
    expect(parseDollars('-5')).toBeNaN()
    expect(parseDollars('abc')).toBeNaN()
  })

  it('shows cents as money', () => {
    expect(formatCents(8995)).toBe('$89.95')
    expect(centsToInput(8995)).toBe('89.95')
    expect(centsToInput(undefined)).toBe('')
  })

  it('bands tire tread in 32nds', () => {
    expect(treadBand(10)).toBe('good')
    expect(treadBand(6)).toBe('good')
    expect(treadBand(5)).toBe('watch')
    expect(treadBand(4)).toBe('watch')
    expect(treadBand(3)).toBe('replace')
    expect(treadBand(2)).toBe('replace')
  })
})

describe('invoice file helpers', () => {
  it('shrinks the longest side only when needed', () => {
    expect(fitSize(1200, 800)).toEqual({ width: 1200, height: 800 })
    expect(fitSize(4800, 3200)).toEqual({ width: 2400, height: 1600 })
    expect(fitSize(3000, 6000)).toEqual({ width: 1200, height: 2400 })
  })

  it('encodes bytes as base64, including large arrays', () => {
    expect(toBase64(new TextEncoder().encode('%PDF-'))).toBe(btoa('%PDF-'))
    const big = new Uint8Array(100_000).fill(65)
    expect(atob(toBase64(big))).toHaveLength(100_000)
  })
})

describe('kinds', () => {
  it('covers every kind the owner asked for', () => {
    expect(KINDS.map((k) => k.key)).toEqual([
      'oil_change', 'tire_rotation', 'tire_tread', 'atf', 'rear_diff', 'air_filter', 'cabin_air_filter', 'battery', 'wipers', 'brakes', 'repair',
    ])
    expect(kindLabel('atf')).toBe('Transmission fluid')
    expect(kindLabel('mystery')).toBe('mystery')
  })

  it('shows saved values readably', () => {
    const wipers = KINDS.find((k) => k.key === 'wipers')!.fields[0]
    expect(showValue(wipers, ['driver', 'rear'])).toBe('Driver side, Rear')
    const balanced = KINDS.find((k) => k.key === 'tire_rotation')!.fields[1]
    expect(showValue(balanced, false)).toBe('No')
    expect(showValue(balanced, undefined)).toBe('')
  })

  it('names vehicles by nickname first', () => {
    expect(vehicleName({ year: 2020, make: 'Toyota', model: 'Highlander' })).toBe('2020 Toyota Highlander')
    expect(vehicleName({ nickname: 'Family car', year: 2020, make: 'Toyota', model: 'Highlander' })).toBe('Family car')
  })
})
