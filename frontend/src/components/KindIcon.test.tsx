import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ICON_CHOICES } from '../lib/icons'
import { KindIcon } from './KindIcon'

function draw(icon: string, size?: number) {
  const { container } = render(<KindIcon icon={icon} size={size} />)
  return container.querySelector('.kind-icon') as HTMLElement
}

const picture = (icon: string) => draw(icon).querySelector('svg')!.innerHTML

describe('KindIcon', () => {
  it('draws a decorative tile for every available icon, each with its own picture', () => {
    const pictures = new Set<string>()
    for (const c of ICON_CHOICES) {
      const tile = draw(c.id)
      expect(tile).toHaveClass('kind-icon', c.id)
      expect(tile).toHaveAttribute('aria-hidden', 'true')
      expect(picture(c.id).length).toBeGreaterThan(40)
      pictures.add(picture(c.id))
    }
    expect(pictures.size).toBe(ICON_CHOICES.length)
  })

  it('offers a tire, a spark plug and an electricity icon', () => {
    const ids = ICON_CHOICES.map((c) => c.id)
    expect(ids).toEqual(expect.arrayContaining(['tire', 'spark_plug', 'bolt']))
  })

  it('falls back to the clipboard for unknown icons', () => {
    expect(draw('something_else')).toHaveClass('clipboard')
    expect(picture('something_else')).toBe(picture('clipboard'))
  })

  it('scales with the requested size', () => {
    expect(draw('battery', 50)).toHaveStyle({ width: '50px', height: '50px' })
  })
})