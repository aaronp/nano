/**
 * The in-memory key/value store, deployed as an eager pod.
 */
import { expect, test } from 'bun:test'
import { Application, AppDeployment, Registry, Pod, type NanoResult } from '@pritzlaff/nano-core'
import uiProvider, { kvMemory } from '../src/index.ts'

const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }
const open = async (config?: unknown) => {
  const r = Registry.create(); r.add(uiProvider)
  const d: AppDeployment = { pods: { kv: Pod.eager(kvMemory, { config }) }, runtimes: { main: { pods: ['kv'], subscriptions: [] } } }
  const app = must(await Application.create(must(AppDeployment.assemble(d, r)), {}))
  const kv = app.call('main', 'kv') as any
  return {
    app,
    get: async (k: string[]) => must(await kv.get(k)),
    put: async (key: string[], value: unknown) => must(await kv.put({ key, value })),
    del: async (k: string[]) => must(await kv.delete(k)),
    keys: async (prefix: string[]) => (must(await kv.list({ prefix })) as { key: string[] }[]).map(e => e.key),
  }
}

test('put then get gives the value; get of a missing key gives null', async () => {
  const s = await open()
  await s.put(['a'], { n: 1 })
  expect(await s.get(['a'])).toEqual({ n: 1 })
  expect(await s.get(['b'])).toBeNull()
})

test('delete removes the key', async () => {
  const s = await open()
  await s.put(['a'], 1); await s.del(['a'])
  expect(await s.get(['a'])).toBeNull()
})

test("list orders by path: ['a'], ['a','b'], ['b']", async () => {
  const s = await open()
  await s.put(['b'], 1); await s.put(['a', 'b'], 2); await s.put(['a'], 3)
  expect(await s.keys([])).toEqual([['a'], ['a', 'b'], ['b']])
})

test('list with a prefix keeps only keys under it, the prefix itself included', async () => {
  const s = await open()
  for (const k of [['t'], ['t', 'x'], ['u']]) await s.put(k, 1)
  expect(await s.keys(['t'])).toEqual([['t'], ['t', 'x']])
})

test("segments with '/', '.' and '' round-trip", async () => {
  const s = await open()
  await s.put(['a/b', '.', ''], 7)
  expect(await s.get(['a/b', '.', ''])).toBe(7)
  expect(await s.keys([])).toEqual([['a/b', '.', '']])
})

test('config entries are there at start and come back after a restart', async () => {
  const s = await open({ entries: [{ key: ['k'], value: 1 }] })
  await s.put(['j'], 2)
  must(await s.app.restart('kv'))
  expect(await s.get(['k'])).toBe(1)
  expect(await s.get(['j'])).toBeNull()
})

test('a stored value is a copy', async () => {
  const s = await open()
  const v = { n: 1 }
  await s.put(['a'], v); v.n = 2
  expect(await s.get(['a'])).toEqual({ n: 1 })
})
