// Step 6: an app. The calculator knows nothing of its history or its log: the app connects them.
import { Type, type Static } from 'typebox'
import { Nano } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

const calculator = Nano.create('acme.calc.Calculator')
  .emit('calculated', Calculated)
  .action('calculate', Sum, Calculated, async ({ a, op, b }, { publish }) => {
    const done = { a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }
    await publish('calculated', done)
    return done
  })
const history = Nano.create('acme.calc.History')
  .state(() => [] as Static<typeof Calculated>[])
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.push(c); return null })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => state)
const log = Nano.create('acme.calc.Log')
  .state(() => [] as string[])
  .action('write', Type.String(), Type.Null(), (line, { state }) => { state.push(line); return null })
  .action('read', Type.Null(), Type.Array(Type.String()), (_, { state }) => state)

// #region app
export const theApp = Nano.app('acme.calc')
  .use({ calculator, history, log })                                     // three pods, named by key
  .subscribe(calculator.events.calculated.andThen(history.actions.save)) // a pipe: each calculated is saved
// #endregion app
// #region mapper
  .subscribe(calculator.actions.calculate                                // each result of calculate…
    .andThen(c => `${c.a} ${c.op} ${c.b} = ${c.result}`)                 // …mapped to a line (a pod of its own)…
    .andThen(log.actions.write))                                         // …and written to the log
// #endregion mapper

export async function main(out: (line: string) => void) {
  // #region deploy
  const { calculator, history, log, app } = await theApp.deploy()        // a client per key, and the Application
  const c = await calculator.calculate({ a: 2, op: '+', b: 3 })          // answers as before
  out(`${c.a} ${c.op} ${c.b} = ${c.result}`)
  out(`history: ${(await history.load()).map(h => `${h.a} ${h.op} ${h.b} = ${h.result}`).join(', ')}`)
  out(`log: ${(await log.read()).join(', ')}`)
  out(`pods: ${Object.keys(app.deployment().pods).join(', ')}`)
  // #endregion deploy
  await app.close()
}
