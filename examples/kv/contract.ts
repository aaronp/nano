/**
 * The key/value store contract: keys are paths, values are JSON. No implementation code; this is what other teams
 * import. `KeyValueStoreDef.KeyValueStore` is the plain TypeScript interface, derived from `api`.
 *
 *   const s: KeyValueStoreDef.KeyValueStore = app.runtime('example.todo.backend').get(KeyValueStoreDef.api)
 *   await s.put({ key: ['todos', '1'], value: { title: 'milk' } }); await s.list({ prefix: ['todos'] })
 */
import { KeyValueStore, KvEntry, KvPath, type Json } from '@pritzlaff/nano-ui'
import { Coord, type Interface } from '@pritzlaff/nano-core'

export type { Json }

/** nano.ui's contract; `ns` stays the namespace of this example's own implementations (`memory`, `backup`). */
export namespace KeyValueStoreDef {
  export const ns = Coord.namespace('example.kv')
  export const Path = KvPath
  export type Path = KvPath
  export const Entry = KvEntry
  export type Entry = KvEntry
  export const api = KeyValueStore
  export type KeyValueStore = Interface.Type<typeof api>
}
