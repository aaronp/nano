import { expect, test } from 'bun:test'
import { Type, type Static } from 'typebox'
import { Nano } from '../src/index.ts'

// An existing library's types, matched by TypeBox schemas.
type ExistingAddRequest = { x: number; y: number }
const AddRequest = Type.Object({ x: Type.Number(), y: Type.Number() })
const AddResponse = Type.Object({ sum: Type.Number() })
const _fits: ExistingAddRequest = {} as Static<typeof AddRequest>

const history = Nano.interface('acme.calc.History')
  .state(() => ({ saved: [] as number[] }))
  .action('save', Type.Number(), Type.Null(), (n, { state }) => { state.saved.push(n); return null })
  .action('load', Type.Null(), Type.Array(Type.Number()), (_, { state }) => state.saved)

const calculator = Nano.interface('acme.calc.Calculator')
  .use(history)
  .action('add', AddRequest, AddResponse, async (req, { deps }) => {
    const sum = req.x + req.y
    await deps.history.save(sum)
    return { sum }
  })
  .action('total', Type.Null(), Type.Number(), async (_, { deps }) => (await deps.history.load()).reduce((a, b) => a + b, 0))
  .emit('tick', Type.Number(), async function* () { yield 1; yield 2 })

test('one chain deploys; .use is a dependency reached through ctx.deps', async () => {
  const app = await calculator.deploy()
  expect(await app.add({ x: 2, y: 3 })).toEqual({ sum: 5 })
  expect(await app.add({ x: 1, y: 1 })).toEqual({ sum: 2 })
  expect(await app.total()).toBe(7)
  // @ts-expect-error: y is a number
  await expect(app.add({ x: 1, y: 'no' })).rejects.toThrow(/invalid-input/)
  expect(Object.keys(app.app.deployment().pods).sort()).toEqual(['calculator', 'history'])
  await app.app.close()
})

test('a dependency used twice is one pod (diamond)', async () => {
  const audit = Nano.interface('acme.audit.Audit').use(history)
    .action('count', Type.Null(), Type.Number(), async (_, { deps }) => (await deps.history.load()).length)
  const front = Nano.interface('acme.calc.Front').use(calculator).use(audit)
    .action('run', AddRequest, Type.Number(), async (req, { deps }) => { await deps.calculator.add(req); return deps.audit.count() })
  const app = await front.deploy()
  expect(await app.run({ x: 1, y: 2 })).toBe(1)
  expect(await app.run({ x: 1, y: 2 })).toBe(2)   // audit sees calculator's saves: one history
  expect(Object.keys(app.app.deployment().pods).sort()).toEqual(['audit', 'calculator', 'front', 'history'])
  await app.app.close()
})

test('.emit is an event the host can hear', async () => {
  const ticker = Nano.interface('acme.clock.Ticker').emit('tick', Type.Number(), async function* () { yield 1; yield 2 })
    .action('ping', Type.Null(), Type.Null(), () => null)
  const app = await ticker.deploy()
  const heard = app.tick()
  await app.ping()   // builds the lazy pod, starting its source
  const got: number[] = []
  for await (const n of heard) { got.push(n); if (got.length === 2) break }
  expect(got).toEqual([1, 2])
  await app.app.close()
})

test('.emit without a source is published by name from an action', async () => {
  const calc = Nano.interface('acme.calc.Pub')
    .emit('calculated', Type.Number())
    .action('add', AddRequest, Type.Number(), async ({ x, y }, { publish }) => {
      await publish('calculated', x + y)
      if (x < 0) {
        // @ts-expect-error: not an event of this chain
        await publish('add', 1)
        // @ts-expect-error: data must fit the event's schema
        await publish('calculated', 'no')
      }
      return x + y
    })
  const app = await calc.deploy()
  const heard = app.calculated()
  await app.add({ x: 2, y: 3 })
  for await (const n of heard) { expect(n).toBe(5); break }
  await app.app.close()
})

test('an .emit source can publish another event by name', async () => {
  const pair = Nano.interface('acme.calc.Pair')
    .emit('a', Type.Number())
    .emit('b', Type.Number(), async function* ({ publish }) { await publish('a', 1) })
    .action('ping', Type.Null(), Type.Null(), () => null)
  const app = await pair.deploy()
  const heard = app.a()
  await app.ping()
  for await (const n of heard) { expect(n).toBe(1); break }
  await app.app.close()
})

test('.config reaches handlers and .deploy() places the pod with its value', async () => {
  const Precision = Type.Object({ precision: Type.Number() })
  const calc = Nano.interface('acme.calc.Rounded').config(Precision, { precision: 2 })
    .action('div', AddRequest, Type.Number(), ({ x, y }, { config }) => Number((x / y).toFixed(config.precision)))
  const app = await calc.deploy()
  expect(await app.div({ x: 1, y: 3 })).toBe(0.33)
  expect(app.app.deployment().pods.rounded!.config).toEqual({ precision: 2 })
  await app.app.close()
})

test('a used chain is placed with its own config', async () => {
  const store = Nano.interface('acme.calc.Store').config(Type.Object({ n: Type.Number() }), { n: 1 })
    .action('n', Type.Null(), Type.Number(), (_, { config }) => config.n)
  const root = Nano.interface('acme.calc.Root').use(store)
    .action('get', Type.Null(), Type.Number(), (_, { deps, config }) => { const none: undefined = config; return deps.store.n() })
  const app = await root.deploy()
  expect(await app.get()).toBe(1)
  expect(app.app.deployment().pods.store!.config).toEqual({ n: 1 })
  expect(app.app.deployment().pods.root!.config).toBeUndefined()
  await app.app.close()
})

test('a config that does not fit its schema is refused at .deploy()', async () => {
  const bad = Nano.interface('acme.calc.Bad').config(Type.Object({ n: Type.Number() }), { n: 'x' } as never)
    .action('ping', Type.Null(), Type.Null(), () => null)
  await expect(bad.deploy()).rejects.toThrow(/config does not fit/)
})
