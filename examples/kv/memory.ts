/**
 * Two in-memory stores: `memory`, and `backup`, a second one to swap to (each pod has its own data; a restart empties
 * it back to its config, `{ entries }`, if any). The store itself is plain TypeScript; nano lifts the plain object `make` returns.
 *
 *   const s = inMemory(); await s.put({ key: ['a'], value: 1 }); await s.get(['a'])   // 1
 *   Pod.eager(memory, { config: { entries: [{ key: ['a'], value: 1 }] } })              // starts holding a
 */
import { Type } from 'typebox'
import { inMemory, kvOrder } from '@pritzlaff/nano-ui'
import { KeyValueStoreDef } from './contract.ts'

export { inMemory, kvOrder as order }

const { api, ns } = KeyValueStoreDef
export const impls = { memory: ns.implementationId('memory'), backup: ns.implementationId('backup') }
/** Optional: the entries a store starts with. */
const Config = Type.Union([Type.Object({ entries: Type.Optional(Type.Array(KeyValueStoreDef.Entry)) }), Type.Undefined()])
const memory = api.impl(impls.memory).config(Config).description('Keeps entries in memory; a restart empties it back to its config.').make(({ config }) => inMemory(config?.entries))
const backup = api.impl(impls.backup).config(Config).description('A second in-memory store, to swap to.').make(({ config }) => inMemory(config?.entries))

export default ns.provider([memory, backup])
