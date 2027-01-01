import { createContext, useContext } from 'react'
import type { MaintType } from '../api'
import { CUSTOM_DEFAULT_ICON } from './icons'
import { genericDef, KINDS, kindDef, type KindDef } from './kinds'

// The maintenance types as the household has set them up (renamed, hidden, custom). App loads them
// and provides them here. Without a provider (tests) the built-in types are used.
export const BUILTIN_TYPES: MaintType[] = KINDS.map((k) => ({ key: k.key, label: k.label, default_label: k.label, builtin: true, retired: false, icon: k.key }))

export type TypesValue = {
  types: MaintType[]
  /** Types offered when adding a record (removed ones are left out). */
  active: MaintType[]
  label: (key: string) => string
  /** The picture id to draw for a type. */
  icon: (key: string) => string
  def: (key: string) => KindDef | undefined
}

export function makeTypes(types: MaintType[]): TypesValue {
  return {
    types,
    active: types.filter((t) => !t.retired),
    label: (key) => types.find((t) => t.key === key)?.label ?? key,
    icon: (key) => types.find((t) => t.key === key)?.icon ?? (kindDef(key) ? key : CUSTOM_DEFAULT_ICON),
    def: (key) => {
      const t = types.find((x) => x.key === key)
      if (t && !t.builtin) return genericDef(t.key, t.label)
      const builtin = kindDef(key)
      return builtin ? { ...builtin, label: t?.label ?? builtin.label } : undefined
    },
  }
}

export const TypesContext = createContext<TypesValue>(makeTypes(BUILTIN_TYPES))
export const useTypes = () => useContext(TypesContext)
