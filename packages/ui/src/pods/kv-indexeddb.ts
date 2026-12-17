import { Type } from 'typebox'
import { Coord } from '@pritzlaff/nano-core'
import { KeyValueStore, type KvRecord, type KvPath } from '../interfaces.ts'

const ns = Coord.namespace('nano.ui')
const STORE = 'entries'
const VERSIONS = 'versions'

/** One request as a promise. */
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })

/** A write transaction as a promise: resolves only once it commits, so a commit failure rejects. */
const commit = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error) })

/** Optional: the database name (default `nano-kv`). */
const Config = Type.Union([Type.Object({ database: Type.Optional(Type.String()) }), Type.Undefined()])
/** Keeps entries in IndexedDB, so they survive a restart and a reload. */
export const kvIndexedDb = KeyValueStore.impl(ns.implementationId('kv-indexeddb')).config(Config)
  .description('Keeps entries in IndexedDB, so they survive a restart and a reload.')
  .make(async ctx => {
    const { config } = ctx
    if (!globalThis.indexedDB) throw new Error('IndexedDB is not available')
    const open = indexedDB.open(config?.database ?? 'nano-kv', 2)
    open.onupgradeneeded = e => {
      if (e.oldVersion < 1) open.result.createObjectStore(STORE)
      if (e.oldVersion < 2) open.result.createObjectStore(VERSIONS)   // 0.6.0 entries have no record here and read as version 1
    }
    const db = await done(open)
    db.onversionchange = () => db.close()
    ctx.addOnCloseListener(() => db.close())
    const tx = (mode: IDBTransactionMode) => db.transaction([STORE, VERSIONS], mode)
    /** The last version of a key (kept past a delete): no record = 1 if the entry exists (0.6.0), else 0. */
    const ver = (v: unknown, exists: boolean) => (v as number | undefined) ?? (exists ? 1 : 0)
    return {
      async get(key) {
        const t = tx('readonly')
        const [value, v] = await Promise.all([done(t.objectStore(STORE).get(key)), done(t.objectStore(VERSIONS).get(key))])
        return value === undefined ? null : { value, version: ver(v, true) }   // stored values are JSON, never undefined
      },
      async put({ key, value, expected }) {
        const t = tx('readwrite'); const c = commit(t)
        const es = t.objectStore(STORE), vs = t.objectStore(VERSIONS)
        // both reads, then the write, run in the transaction's active window; a failed read aborts it, so the commit rejection must be handled
        const [v, k] = await Promise.all([done(vs.get(key)), done(es.getKey(key))]).catch(e => { c.catch(() => {}); throw e })
        const last = ver(v, k !== undefined), current = k === undefined ? 0 : last   // a deleted key is missing (0) but counts on from its last version
        if (expected !== undefined && expected !== current) { t.abort(); await c.catch(() => {}); return { ok: false, reason: 'conflict', version: current } }
        es.put(value, key); vs.put(last + 1, key)
        await c
        return { ok: true, version: last + 1 }
      },
      async delete(key) { const t = tx('readwrite'); const c = commit(t); t.objectStore(STORE).delete(key); await c },   // the versions record stays, as the counter
      async list({ prefix }) {
        // an array sorts after every string, so [...prefix, []] closes the range over keys starting with prefix
        const range = prefix.length ? IDBKeyRange.bound(prefix, [...prefix, []]) : undefined
        const t = tx('readonly')   // one transaction, so keys, values and versions match
        const es = t.objectStore(STORE), vs = t.objectStore(VERSIONS)
        const [keys, values, vkeys, vers] = await Promise.all([done(es.getAllKeys(range)) as Promise<KvPath[]>, done(es.getAll(range)), done(vs.getAllKeys(range)), done(vs.getAll(range))])
        const byKey = new Map(vkeys.map((k, i) => [JSON.stringify(k), vers[i] as number]))
        return keys.map((key, i): KvRecord => ({ key, value: values[i], version: byKey.get(JSON.stringify(key)) ?? 1 }))
      },
    }
  })
