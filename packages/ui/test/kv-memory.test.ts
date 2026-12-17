/**
 * The in-memory key/value store, deployed as an eager pod.
 */
import { expect, test } from 'bun:test'
import { kvMemory } from '../src/index.ts'
import { kvContract, must, openPods } from './kv-contract.ts'

const open = async (config?: unknown) => {
  const { app, store } = await openPods({ kv: { impl: kvMemory, config } })
  return { app, ...store('kv') }
}

kvContract('memory', open)

test('config entries are there at start and come back after a restart', async () => {
  const s = await open({ entries: [{ key: ['k'], value: 1 }] })
  expect(await s.get(['k'])).toEqual({ value: 1, version: 1 })
  await s.put(['j'], 2)
  must(await s.app.restart('kv'))
  expect(await s.get(['k'])).toEqual({ value: 1, version: 1 })
  expect(await s.get(['j'])).toBeNull()
})
