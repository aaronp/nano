import { expect, test } from 'bun:test'
import { Type } from 'typebox'
import { Nano, port } from '../src/index.ts'

const Sum = Type.Object({ a: Type.Number(), b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), b: Type.Number(), result: Type.Number() })

const history = Nano.create('acme.flow.History')
  .state(() => [] as unknown[])
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.push(c); return null })
  .action('load', Type.Array(Type.Unknown()), ({ state }) => state)
const log = Nano.create('acme.flow.Log')
  .state(() => [] as number[])
  .action('append', Type.Number(), Type.Null(), (n, { state }) => { state.push(n); return null })
  .action('entries', Type.Array(Type.Number()), ({ state }) => state)
const calculator = Nano.create('acme.flow.Calculator')
  .emit('calculated', Calculated)
  .action('calculate', Sum, Calculated, async ({ a, b }, { publish }) => {
    const c = { a, b, result: a + b }
    await publish('calculated', c)
    return c
  })

test('a handle to a handle is a pipe', async () => {
  const theApp = Nano.app('acme.flow').use({ calculator, history })
    .subscribe(calculator.events.calculated.andThen(history.actions.save))
  expect(theApp.deployment.runtimes.main!.subscriptions).toContainEqual({ kind: 'pipe', from: 'calculator',
    source: port(calculator.interface, calculator.interface.ops.calculated), to: 'history', target: port(history.interface, history.interface.ops.save) })
  const { calculator: calc, history: hist, app } = await theApp.deploy()
  await calc.calculate({ a: 2, b: 3 })
  expect(await hist.load()).toEqual([{ a: 2, b: 3, result: 5 }])
  await app.close()
})

test('a function between is a compiled mapper pod; the caller still gets its own result', async () => {
  const k = 10   // captured: compiled, not serialised
  const theApp = Nano.app('acme.flow').use({ calculator, log })
    .subscribe(calculator.actions.calculate.andThen(c => c.result * k).andThen(log.actions.append))
  expect(Object.keys(theApp.deployment.pods).sort()).toEqual(['calculator', 'calculatorCalculateToLogAppend', 'log'])
  const { calculator: calc, log: l, app } = await theApp.deploy()
  expect(await calc.calculate({ a: 2, b: 3 })).toEqual({ a: 2, b: 3, result: 5 })
  expect(await l.entries()).toEqual([50])
  await app.close()
})

test('consecutive functions fold into one mapper', async () => {
  const theApp = Nano.app('acme.flow').use({ calculator, log })
    .subscribe(calculator.actions.calculate.andThen(c => c.result).andThen(n => n + 1).andThen(n => n * 2).andThen(log.actions.append))
  expect(Object.keys(theApp.deployment.pods)).toHaveLength(3)
  const { calculator: calc, log: l, app } = await theApp.deploy()
  await calc.calculate({ a: 1, b: 1 })
  expect(await l.entries()).toEqual([6])
  await app.close()
})

test('a mapper that throws fails its own call, not the source caller', async () => {
  const theApp = Nano.app('acme.flow').use({ calculator, log })
    .subscribe(calculator.actions.calculate.andThen((): number => { throw new Error('no') }).andThen(log.actions.append))
  const { calculator: calc, log: l, app } = await theApp.deploy()
  expect(await calc.calculate({ a: 1, b: 1 })).toEqual({ a: 1, b: 1, result: 2 })
  expect(await l.entries()).toEqual([])
  await app.close()
})

test('flows are typed end to end', () => {
  const theApp = Nano.app('acme.flow').use({ calculator, log })
  // @ts-expect-error: a flow ends in a handle, not a function
  theApp.subscribe(calculator.actions.calculate.andThen(c => c.result))
  // @ts-expect-error: append takes a number, not a Calculated
  theApp.subscribe(calculator.actions.calculate.andThen(log.actions.append))
  // @ts-expect-error: a number | string does not fit append's number
  theApp.subscribe(calculator.actions.calculate.andThen(c => (c.result > 0 ? c.result : 'none')).andThen(log.actions.append))
  // @ts-expect-error: a handle to an event is not a pipe's target
  calculator.actions.calculate.andThen(calculator.events.calculated)
})

test('a handle whose chain the app does not reach is refused', () => {
  const theApp = Nano.app('acme.flow').use({ calculator }).subscribe(calculator.events.calculated.andThen(history.actions.save))
  expect(() => theApp.deployment).toThrow(/acme.flow.History/)
})

test('app.provider is one namespace\'s provider, mappers included; another namespace is refused', () => {
  const theApp = Nano.app('acme.flow').use({ calculator, log })
    .subscribe(calculator.actions.calculate.andThen(c => c.result).andThen(log.actions.append))
  expect(theApp.provider.coord).toBe('acme.flow')
  expect([...theApp.provider.implementations.keys()].sort())
    .toEqual(['acme.flow/calculator', 'acme.flow/calculatorCalculateToLogAppend', 'acme.flow/log'])
  const stray = Nano.create('acme.other.Thing').action('ping', Type.Null(), () => null)
  expect(() => Nano.app('acme.flow').use({ calculator, stray }).provider).toThrow(/acme.other.Thing/)
})

test('a resolved event subscription keeps its interface when another pod has the same event', async () => {
  const panel = (name: string) => Nano.create(name)
    .emit('changed', Type.String())
    .action('select', Type.String(), Type.Null(), async (value, { publish }) => {
      await publish('changed', value)
      return null
    })
  const first = panel('acme.flow.First'), second = panel('acme.flow.Second')
  const runtime = await Nano.app('acme.flow').use({ first, second }).deploy()
  try {
    const events = runtime.second.changed()[Symbol.asyncIterator]()
    const next = events.next()
    await runtime.first.select('a')
    await runtime.second.select('b')
    expect((await next).value).toBe('b')
    await events.return?.()
  } finally { await runtime.app.close() }
})
