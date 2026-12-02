// The history: the calculations saved, oldest first, in `localStorage` (memory where there is none).
import type { Static } from 'typebox'
import { Type } from 'typebox'
import { Nano } from '@pritzlaff/nano-core'
import { Calculated } from './schemas.ts'

const KEY = 'acme.template:history'
/** The origin's localStorage, or undefined where there is none (or it throws, as in a sandboxed frame). */
const local = (): Storage | undefined => { try { return globalThis.localStorage ?? undefined } catch { return undefined } }

// #region history
export const history = Nano.interface('acme.template.History')
  .state(() => ({ ls: local(), memory: [] as Static<typeof Calculated>[] }))   // once per instance
  .action('save', Calculated, Type.Null(), (c, { state }) => {
    const all = [...load(state), c]
    if (state.ls) state.ls.setItem(KEY, JSON.stringify(all)); else state.memory = all
    return null
  })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => load(state))
// #endregion history

function load(s: { ls?: Storage; memory: Static<typeof Calculated>[] }) {
  return s.ls ? JSON.parse(s.ls.getItem(KEY) ?? '[]') as Static<typeof Calculated>[] : s.memory
}
