// At a glance: nano's front door, `Nano.create(...)…deploy()`, on a calculator. Regions are shown in docs-site/at-a-glance.md.
import { Type, type Static } from 'typebox'
import { Nano } from '@pritzlaff/nano-core'

export async function hello(log: (line: string) => void) {
  // #region hello
  const app = await Nano.create('acme.calc.Calculator')
    .action('add', Type.Object({ x: Type.Number(), y: Type.Number() }), Type.Number(), ({ x, y }) => x + y)
    .deploy()

  log(`2 + 3 = ${await app.add({ x: 2, y: 3 })}`)
  // #endregion hello
  await app.app.close()
}

// #region types
// Your library's types, as they are:
type AddRequest = { x: number; y: number }
type AddResponse = { sum: number }

// Their schemas: checked on every message, and the source of the handler's types.
const AddRequest = Type.Object({ x: Type.Number(), y: Type.Number() })
const AddResponse = Type.Object({ sum: Type.Number() })

// If a schema and your type drift apart, this stops compiling.
const _in: AddRequest = {} as Static<typeof AddRequest>
const _out: AddResponse = {} as Static<typeof AddResponse>
// #endregion types

// #region state
export const history = Nano.create('acme.calc.History')
  .state(() => ({ saved: [] as number[] }))   // made once per instance: a restart starts empty
  .action('save', Type.Number(), Type.Null(), (n, { state }) => { state.saved.push(n); return null })
  .action('load', Type.Null(), Type.Array(Type.Number()), (_, { state }) => state.saved)
// #endregion state

// #region use
export const calculator = Nano.create('acme.calc.Calculator')
  .use({ history })                                // a dependency: ctx.deps.history
  .action('add', AddRequest, AddResponse, async ({ x, y }, { deps }) => {
    await deps.history.save(x + y)             // a message to the history pod, typed by its interface
    return { sum: x + y }
  })
  .action('total', Type.Null(), Type.Number(), async (_, { deps }) => (await deps.history.load()).reduce((a, b) => a + b, 0))
// #endregion use

// #region nest
const audit = Nano.create('acme.audit.Audit')
  .use({ history })
  .action('count', Type.Null(), Type.Number(), async (_, { deps }) => (await deps.history.load()).length)

export const desk = Nano.create('acme.calc.Desk')
  .use({ calculator })
  .use({ audit })                                  // both use history: it is deployed once, shared
  .action('add', AddRequest, Type.Object({ sum: Type.Number(), count: Type.Number() }), async (req, { deps }) => {
    const { sum } = await deps.calculator.add(req)
    return { sum, count: await deps.audit.count() }
  })
// #endregion nest

// #region emit
export const clock = Nano.create('acme.clock.Clock')
  .emit('tick', Type.Number(), async function* () { for (let n = 1; n <= 3; n++) yield n })
  .action('start', Type.Null(), Type.Null(), () => null)
// #endregion emit

// #region connect
const adder = Nano.create('acme.calc.Adder')
  .action('add', AddRequest, AddResponse, ({ x, y }) => ({ sum: x + y }))

const ledger = Nano.create('acme.calc.Ledger')
  .state(() => [] as string[])
  .action('write', Type.String(), Type.Null(), (line, { state }) => { state.push(line); return null })
  .action('read', Type.Null(), Type.Array(Type.String()), (_, { state }) => state)

export const books = Nano.app('acme.calc')
  .use({ adder, ledger })                                         // two pods, neither knowing the other
  .subscribe(adder.actions.add                                    // each result of add…
    .andThen(r => `sum ${r.sum}`)                                 // …mapped (a pod of its own)…
    .andThen(ledger.actions.write))                               // …and written to the ledger
// #endregion connect

export async function main(log: (line: string) => void) {
  await hello(log)
  {
    // #region deploy
    const app = await calculator.deploy()
    await app.add({ x: 2, y: 3 })
    await app.add({ x: 4, y: 4 })
    log(`total: ${await app.total()}`)
    // #endregion deploy
    // #region checked
    try { await app.add({ x: 1, y: '2' } as never) } catch (e) { log((e as Error).message.split(':')[0]!) }
    // #endregion checked
    // #region underneath
    log(Object.keys(app.app.deployment().pods).join(', '))   // the Application's own deployment, as data
    log(String(calculator.interface.coord))                  // the Interface value: implement it again, elsewhere
    // #endregion underneath
    await app.app.close()
  }
  {
    const app = await desk.deploy()
    await app.add({ x: 1, y: 2 })
    log(JSON.stringify(await app.add({ x: 3, y: 4 })))
    log(Object.keys(app.app.deployment().pods).sort().join(', '))
    await app.app.close()
  }
  {
    // #region listen
    const app = await clock.deploy()
    const ticks = app.tick()                   // hear from this line on
    await app.start()                          // builds the pod; its source starts
    for await (const n of ticks) { log(`tick ${n}`); if (n === 3) break }
    // #endregion listen
    await app.app.close()
  }
  {
    // #region books
    const { adder, ledger, app } = await books.deploy()   // a client per key, and the Application
    await adder.add({ x: 2, y: 3 })                         // answers { sum: 5 }, as always
    log(JSON.stringify(await ledger.read()))                // ["sum 5"]
    log(Object.keys(app.deployment().pods).join(', '))
    // #endregion books
    await app.close()
  }
}
