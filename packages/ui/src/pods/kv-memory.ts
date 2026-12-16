import { Type } from 'typebox'
import { Coord, type Interface } from '@pritzlaff/nano-core'
import { KeyValueStore, KvEntry, type KvPath, type KvRecord } from '../interfaces.ts'

const ns = Coord.namespace('nano.ui')

/** Shorter paths first, then segment by segment. */
export const kvOrder = (a: KvPath, b: KvPath): number => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1
  return a.length - b.length
}

/** A store in a Map, starting with `entries` (a later one wins, version 1): versioned CRUD. */
export function inMemory(entries: KvEntry[] = []): Interface.Type<typeof KeyValueStore> {
  const data = new Map<string, KvRecord>(entries.map(e => [JSON.stringify(e.key), structuredClone({ ...e, version: 1 })]))   // by JSON of the path
  return {
    async get(key) { const r = data.get(JSON.stringify(key)); return r ? structuredClone({ value: r.value, version: r.version }) : null },
    async put({ key, value, expected }) {
      const id = JSON.stringify(key), current = data.get(id)?.version ?? 0
      if (expected !== undefined && expected !== current) return { ok: false, reason: 'conflict', version: current }
      data.set(id, structuredClone({ key, value, version: current + 1 }))
      return { ok: true, version: current + 1 }
    },
    async delete(key) { data.delete(JSON.stringify(key)) },
    async list({ prefix }) {
      return [...data.values()].filter(e => prefix.every((p, i) => e.key[i] === p)).sort((a, b) => kvOrder(a.key, b.key)).map(e => structuredClone(e))
    },
  }
}

/** Optional: the entries a store starts with. */
const Config = Type.Union([Type.Object({ entries: Type.Optional(Type.Array(KvEntry)) }), Type.Undefined()])
/** Keeps entries in memory; a restart empties it back to its config. */
export const kvMemory = KeyValueStore.impl(ns.implementationId('kv-memory')).config(Config)
  .description('Keeps entries in memory; a restart empties it back to its config.').make(({ config }) => inMemory(config?.entries))
