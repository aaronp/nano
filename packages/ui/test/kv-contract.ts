/**
 * The key/value contract every store passes: `kvContract(name, deploy)` registers the shared cases.
 */
import { expect, test } from 'bun:test'
import { Application, AppDeployment, Registry, Pod, type NanoResult, type Implementation } from '@pritzlaff/nano-core'
import uiProvider from '../src/index.ts'

export const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }

/** Deploys the given store pods (name to implementation and config) on one runtime. */
export const openPods = async (pods: Record<string, { impl: Implementation; config?: unknown }>) => {
  const r = Registry.create(); r.add(uiProvider)
  const d: AppDeployment = {
    pods: Object.fromEntries(Object.entries(pods).map(([n, p]) => [n, Pod.eager(p.impl, { config: p.config })])),
    runtimes: { main: { pods: Object.keys(pods), subscriptions: [] } },
  }
  const app = must(await Application.create(must(AppDeployment.assemble(d, r)), {}))
  const store = (name: string) => {
    const kv = app.call('main', name) as any
    return {
      get: async (k: string[]) => must(await kv.get(k)),
      put: async (key: string[], value: unknown) => must(await kv.put({ key, value })),
      del: async (k: string[]) => must(await kv.delete(k)),
      keys: async (prefix: string[]) => (must(await kv.list({ prefix })) as { key: string[] }[]).map(e => e.key),
    }
  }
  return { app, store }
}

export type Open = (config?: unknown) => Promise<{
  app: Application
  get(k: string[]): Promise<any>
  put(key: string[], value: unknown): Promise<any>
  del(k: string[]): Promise<any>
  keys(prefix: string[]): Promise<string[][]>
}>

export function kvContract(name: string, open: Open) {
  test(`${name}: put then get gives the value; get of a missing key gives null`, async () => {
    const s = await open()
    await s.put(['a'], { n: 1 })
    expect(await s.get(['a'])).toEqual({ n: 1 })
    expect(await s.get(['b'])).toBeNull()
  })

  test(`${name}: delete removes the key`, async () => {
    const s = await open()
    await s.put(['a'], 1); await s.del(['a'])
    expect(await s.get(['a'])).toBeNull()
  })

  test(`${name}: delete of a missing key is fine`, async () => {
    const s = await open()
    await s.del(['nope'])
    expect(await s.get(['nope'])).toBeNull()
  })

  test(`${name}: list orders by path: ['a'], ['a','b'], ['b']`, async () => {
    const s = await open()
    await s.put(['b'], 1); await s.put(['a', 'b'], 2); await s.put(['a'], 3)
    expect(await s.keys([])).toEqual([['a'], ['a', 'b'], ['b']])
  })

  test(`${name}: list with a prefix keeps only keys under it, the prefix itself included`, async () => {
    const s = await open()
    for (const k of [['t'], ['t', 'x'], ['u']]) await s.put(k, 1)
    expect(await s.keys(['t'])).toEqual([['t'], ['t', 'x']])
  })

  test(`${name}: a prefix matching nothing lists []`, async () => {
    const s = await open()
    await s.put(['a'], 1)
    expect(await s.keys(['zzz'])).toEqual([])
  })

  test(`${name}: segments with '/', '.' and '' round-trip`, async () => {
    const s = await open()
    await s.put(['a/b', '.', ''], 7)
    expect(await s.get(['a/b', '.', ''])).toBe(7)
    expect(await s.keys([])).toEqual([['a/b', '.', '']])
  })

  test(`${name}: a stored value is a copy`, async () => {
    const s = await open()
    const v = { n: 1 }
    await s.put(['a'], v); v.n = 2
    const got = await s.get(['a'])
    expect(got).toEqual({ n: 1 })
    got.n = 3
    expect(await s.get(['a'])).toEqual({ n: 1 })
  })

  test(`${name}: a sibling sharing a prefix's start is not listed`, async () => {
    const s = await open()
    for (const k of [['t'], ['t', 'x'], ['tt']]) await s.put(k, 1)
    expect(await s.keys(['t'])).toEqual([['t'], ['t', 'x']])
  })
}
