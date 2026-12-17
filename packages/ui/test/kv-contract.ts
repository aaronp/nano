/**
 * The key/value contract every store passes: `kvContract(name, deploy)` registers the shared cases.
 */
import { expect, test } from 'bun:test'
import { Application, AppDeployment, Registry, Pod, type NanoResult, type Implementation } from '@pritzlaff/nano-core'
import type { KvPutResult, KvRead, KvRecord } from '../src/index.ts'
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
      get: async (k: string[]) => must(await kv.get(k)) as KvRead | null,
      val: async (k: string[]) => (must(await kv.get(k)) as { value: unknown } | null)?.value ?? null,
      put: async (key: string[], value: unknown, expected?: number) => must(await kv.put({ key, value, expected })) as KvPutResult,
      del: async (k: string[]) => must(await kv.delete(k)),
      list: async (prefix: string[]) => must(await kv.list({ prefix })) as KvRecord[],
      keys: async (prefix: string[]) => (must(await kv.list({ prefix })) as { key: string[] }[]).map(e => e.key),
    }
  }
  return { app, store }
}

export type Open = (config?: unknown) => Promise<{
  app: Application
  get(k: string[]): Promise<KvRead | null>
  val(k: string[]): Promise<any>
  put(key: string[], value: unknown, expected?: number): Promise<KvPutResult>
  list(prefix: string[]): Promise<KvRecord[]>
  del(k: string[]): Promise<any>
  keys(prefix: string[]): Promise<string[][]>
}>

export function kvContract(name: string, open: Open) {
  test(`${name}: put then get gives the value; get of a missing key gives null`, async () => {
    const s = await open()
    await s.put(['a'], { n: 1 })
    expect(await s.val(['a'])).toEqual({ n: 1 })
    expect(await s.val(['b'])).toBeNull()
  })

  test(`${name}: delete removes the key`, async () => {
    const s = await open()
    await s.put(['a'], 1); await s.del(['a'])
    expect(await s.val(['a'])).toBeNull()
  })

  test(`${name}: delete of a missing key is fine`, async () => {
    const s = await open()
    await s.del(['nope'])
    expect(await s.val(['nope'])).toBeNull()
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
    expect(await s.val(['a/b', '.', ''])).toBe(7)
    expect(await s.keys([])).toEqual([['a/b', '.', '']])
  })

  test(`${name}: a stored value is a copy`, async () => {
    const s = await open()
    const v = { n: 1 }
    await s.put(['a'], v); v.n = 2
    const got = await s.val(['a'])
    expect(got).toEqual({ n: 1 })
    got.n = 3
    expect(await s.val(['a'])).toEqual({ n: 1 })
  })

  test(`${name}: a sibling sharing a prefix's start is not listed`, async () => {
    const s = await open()
    for (const k of [['t'], ['t', 'x'], ['tt']]) await s.put(k, 1)
    expect(await s.keys(['t'])).toEqual([['t'], ['t', 'x']])
  })

  test(`${name}: a first put is version 1, each put after adds 1; get and list carry it`, async () => {
    const s = await open()
    expect(await s.put(['a'], 1)).toEqual({ ok: true, version: 1 })
    expect(await s.put(['a'], 2)).toEqual({ ok: true, version: 2 })
    expect(await s.get(['a'])).toEqual({ value: 2, version: 2 })
    expect(await s.list([])).toEqual([{ key: ['a'], value: 2, version: 2 }])
  })
  test(`${name}: put with the current version writes; with a stale one is a conflict giving the current version, and writes nothing`, async () => {
    const s = await open()
    await s.put(['a'], 1); await s.put(['a'], 2)
    expect(await s.put(['a'], 3, 1)).toEqual({ ok: false, reason: 'conflict', version: 2 })
    expect(await s.get(['a'])).toEqual({ value: 2, version: 2 })
    expect(await s.put(['a'], 3, 2)).toEqual({ ok: true, version: 3 })
  })
  test(`${name}: expected 0 creates only a missing key; a deleted key is missing again`, async () => {
    const s = await open()
    expect(await s.put(['a'], 1, 0)).toEqual({ ok: true, version: 1 })
    expect(await s.put(['a'], 2, 0)).toEqual({ ok: false, reason: 'conflict', version: 1 })
    await s.del(['a'])
    expect((await s.put(['a'], 3, 0)).ok).toBe(true)
  })
  test(`${name}: a delete keeps the version count: the next write continues it, and a stale writer conflicts at 0`, async () => {
    const s = await open()
    await s.put(['a'], 1); await s.put(['a'], 2); await s.del(['a'])
    expect(await s.get(['a'])).toBeNull()
    expect(await s.put(['a'], 3, 2)).toEqual({ ok: false, reason: 'conflict', version: 0 })
    expect(await s.put(['a'], 3, 0)).toEqual({ ok: true, version: 3 })
  })
  test(`${name}: expected n on a missing key is a conflict at version 0`, async () => {
    const s = await open()
    expect(await s.put(['nope'], 1, 4)).toEqual({ ok: false, reason: 'conflict', version: 0 })
  })
  test(`${name}: a stored null reads as a value, not as missing`, async () => {
    const s = await open()
    await s.put(['n'], null)
    expect(await s.get(['n'])).toEqual({ value: null, version: 1 })
  })
}
