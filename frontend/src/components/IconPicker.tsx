import { KindIcon } from './KindIcon'
import { ICON_CHOICES } from '../lib/icons'

// Choose a picture for a maintenance type.
export function IconPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <fieldset className="icon-grid" role="radiogroup" aria-label="Picture">
      <legend>Picture</legend>
      {ICON_CHOICES.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.label} className="icon-choice" onClick={() => onChange(c.id)}>
          <KindIcon icon={c.id} size={40} />
          {c.label}
        </button>
      ))}
    </fieldset>
  )
}