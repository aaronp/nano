import { Type } from 'typebox'
import { Coord, type Interface } from '@pritzlaff/nano-core'
import { KeyValueStore, KvEntry, type KvPath, type KvRecord } from '../interfaces.ts'

const ns = Coord.namespace('nano.ui')

/** Shorter paths first, then segment by segment. */
export const kvOrder = (a: KvPath, b: KvPath): number => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1
  return a.length - b.length
}

/** A store in a Map, starting with `entries` (a later one wins, version 1): versioned CRUD. A delete keeps the key's last version as a counter. */
export function inMemory(entries: KvEntry[] = []): Interface.Type<typeof KeyValueStore> {
  const data = new Map<string, KvRecord>(entries.map(e => [JSON.stringify(e.key), structuredClone({ ...e, version: 1 })]))   // by JSON of the path
  const last = new Map<string, number>([...data].map(([id, r]) => [id, r.version]))   // the last version of each key, kept past a delete
  return {
    async get(key) { const r = data.get(JSON.stringify(key)); return r ? structuredClone({ value: r.value, version: r.version }) : null },
    async put({ key, value, expected }) {
      const id = JSON.stringify(key), current = data.get(id)?.version ?? 0, next = (last.get(id) ?? 0) + 1
      if (expected !== undefined && expected !== current) return { ok: false, reason: 'conflict', version: current }
      data.set(id, structuredClone({ key, value, version: next })); last.set(id, next)
      return { ok: true, version: next }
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
