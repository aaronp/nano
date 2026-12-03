import { describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { port, success } from '@pritzlaff/nano-core'
import { calculator } from '../src/calculator.ts'
import { history } from '../src/history.ts'
import { must, open } from './app.ts'

describe('the template, headless', () => {
  test('nano.json is what the chains make', async () => {
    const f = await Bun.file(new URL('../nano.json', import.meta.url)).json()
    expect(f.pods.calculator.implementation).toBe(String(calculator.implementation.coord))
    expect(f.pods.history.implementation).toBe(String(history.implementation.coord))
    const pipe = f.runtimes.main.subscriptions[0]
    expect(pipe.source).toBe(port(calculator.interface, calculator.interface.ops.calculated))
    expect(pipe.target).toBe(port(history.interface, history.interface.ops.save))
  })

  test('a nano.json saved by nano-app (a host document) opens the same', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nano-template-saved-'))
    try {
      const file = join(dir, 'nano.json')
      await Bun.write(file, JSON.stringify({ app: await Bun.file(new URL('../nano.json', import.meta.url)).json(), outline: { title: 'x' }, host: {} }))
      const { app } = await open(pathToFileURL(file))
      expect(await app.call('main', 'calculator').calculate({ a: 2, op: '+', b: 3 })).toMatchObject({ ok: true, value: { result: 5 } })
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  // #region headless
  test('2 + 3 is 5, and the pipe saves it to the history', async () => {
    const { app } = await open()
    const main = app.runtime('main')
    expect(await main.get(calculator.interface).calculate({ a: 2, op: '+', b: 3 })).toEqual({ a: 2, op: '+', b: 3, result: 5 })
    expect(await main.get(history.interface).load()).toEqual([{ a: 2, op: '+', b: 3, result: 5 }])
  })
  // #endregion headless

  test('1 / 0 fails invalid-input, and nothing is saved', async () => {
    const { app } = await open()
    const r = await app.call('main', 'calculator').calculate({ a: 1, op: '/', b: 0 })
    expect(r).toMatchObject({ ok: false, fail: { type: 'invalid-input' } })
    expect(await app.call('main', 'history').load(null)).toEqual(success([]))
  })

  test('evaluate answers like calculate, and publishes nothing: the history stays empty', async () => {
    const { app } = await open()
    const main = app.runtime('main')
    expect(await main.get(calculator.interface).evaluate({ a: 2, op: '*', b: 3 })).toEqual({ a: 2, op: '*', b: 3, result: 6 })
    expect(await main.get(history.interface).load()).toEqual([])
  })

  test('results are rounded to the pod\'s precision (6, in nano.json), and the pipe still saves them', async () => {
    const f = await Bun.file(new URL('../nano.json', import.meta.url)).json()
    expect(f.pods.calculator.config).toEqual({ precision: 6 })
    const main = (await open()).app.runtime('main')
    expect((await main.get(calculator.interface).calculate({ a: 1, op: '/', b: 3 })).result).toBe(0.333333)
    expect(await main.get(history.interface).load()).toEqual([{ a: 1, op: '/', b: 3, result: 0.333333 }])
  })

  test('a deployment that gives the calculator no config (saved before it had one) still loads, at 6 places', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nano-template-noconfig-'))
    try {
      const f = await Bun.file(new URL('../nano.json', import.meta.url)).json()
      delete f.pods.calculator.config
      const file = join(dir, 'nano.json')
      await Bun.write(file, JSON.stringify(f))
      const { app } = await open(pathToFileURL(file))
      expect(must(await app.call('main', 'calculator').calculate({ a: 2, op: '/', b: 3 }))).toMatchObject({ result: 0.666667 })
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('each op', async () => {
    const calc = (await open()).app.call('main', 'calculator')
    for (const [op, result] of [['+', 7], ['-', 3], ['*', 10], ['/', 2.5]] as const)
      expect(must(await calc.calculate({ a: 5, op, b: 2 }))).toMatchObject({ result })
  })

  test('without localStorage the history is kept in memory', async () => {
    const saved = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!
    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true })
    try {
      const history = (await open()).app.call('main', 'history')
      must(await history.save({ a: 1, op: '*', b: 1, result: 1 }))
      expect(await history.load(null)).toEqual(success([{ a: 1, op: '*', b: 1, result: 1 }]))
    } finally { Object.defineProperty(globalThis, 'localStorage', saved) }
  })
})
