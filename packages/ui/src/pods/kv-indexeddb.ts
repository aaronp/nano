import { Type } from 'typebox'
import { Coord } from '@pritzlaff/nano-core'
import { KeyValueStore, type KvEntry, type KvPath } from '../interfaces.ts'

const ns = Coord.namespace('nano.ui')
const STORE = 'entries'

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
    const open = indexedDB.open(config?.database ?? 'nano-kv', 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    const db = await done(open)
    db.onversionchange = () => db.close()
    ctx.addOnCloseListener(() => db.close())
    const store = (mode: IDBTransactionMode) => db.transaction(STORE, mode).objectStore(STORE)
    const write = (f: (os: IDBObjectStore) => void) => { const os = store('readwrite'); const c = commit(os.transaction); f(os); return c }
    return {
      async get(key) { return (await done(store('readonly').get(key))) ?? null },
      async put({ key, value }) { await write(os => os.put(value, key)) },
      async delete(key) { await write(os => os.delete(key)) },
      async list({ prefix }) {
        // an array sorts after every string, so [...prefix, []] closes the range over keys starting with prefix
        const range = prefix.length ? IDBKeyRange.bound(prefix, [...prefix, []]) : undefined
        const os = store('readonly')   // one transaction, so keys and values match
        const [keys, values] = await Promise.all([done(os.getAllKeys(range)) as Promise<KvPath[]>, done(os.getAll(range))])
        return keys.map((key, i): KvEntry => ({ key, value: values[i] }))
      },
    }
  })
