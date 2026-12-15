/**
 * The IndexedDB key/value store, on fake-indexeddb.
 */
import 'fake-indexeddb/auto'
import { expect, test } from 'bun:test'
import { kvIndexedDb } from '../src/index.ts'
import { kvContract, must, openPods } from './kv-contract.ts'

let n = 0
/** A fresh database per test, so cases do not see each other's entries. */
const open = async (config?: unknown) => {
  const { app, store } = await openPods({ kv: { impl: kvIndexedDb, config: { database: `db-${++n}`, ...(config as object) } } })
  return { app, ...store('kv') }
}

kvContract('indexeddb', open)

test('entries survive a restart', async () => {
  const s = await open()
  await s.put(['j'], 2)
  must(await s.app.restart('kv'))
  expect(await s.get(['j'])).toBe(2)
})

test('two databases are separate', async () => {
  const { store } = await openPods({ a: { impl: kvIndexedDb, config: { database: 'one' } }, b: { impl: kvIndexedDb, config: { database: 'two' } } })
  await store('a').put(['x'], 1)
  expect(await store('b').get(['x'])).toBeNull()
})

test('with no indexedDB the build fails', async () => {
  const saved = globalThis.indexedDB
  // @ts-expect-error removed for the test
  delete globalThis.indexedDB
  try {
    const s = await open()
    const r = await ((s.app.call('main', 'kv') as any).get(['a']))
    expect(r.ok).toBe(false)
    expect(r.fail.reason).toContain('IndexedDB')
  } finally { globalThis.indexedDB = saved }
})

test('put fails when its transaction aborts after the request succeeds', async () => {
  const s = await open()
  const real = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...a: Parameters<IDBObjectStore['put']>) {
    const r = real.apply(this, a)
    r.addEventListener('success', () => this.transaction.abort())
    return r
  }
  try {
    const r = await ((s.app.call('main', 'kv') as any).put({ key: ['q'], value: 1 }))
    expect(r.ok).toBe(false)
  } finally { IDBObjectStore.prototype.put = real }
  expect(await s.get(['q'])).toBeNull()
})
