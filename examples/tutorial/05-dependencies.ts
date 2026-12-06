// Step 5: the calculator uses a history, keeps nothing itself, and rounds to its configured precision.
import { Type, type Static } from 'typebox'
import { Nano } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })
const Precision = Type.Object({ precision: Type.Integer({ minimum: 0 }) })

// #region history
export const history = Nano.create('acme.calc.History')
  .state(() => ({ saved: [] as Static<typeof Calculated>[] }))   // made once per instance: a restart starts empty
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.saved.push(c); return null })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => state.saved)
// #endregion history

// #region use
export const calculator = Nano.create('acme.calc.Calculator')
  .use({ history })                                   // ctx.deps.history, typed by History
  .config(Precision, { precision: 2 })                // the pod's config, and the value .deploy() places it with
  .action('calculate', Sum, Calculated, async ({ a, op, b }, { deps, config }) => {
    const exact = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b
    const done = { a, op, b, result: Number(exact.toFixed(config.precision)) }
    await deps.history.save(done)                     // a message to the history pod
    return done
  })
  .action('history', Type.Null(), Type.Array(Calculated), (_, { deps }) => deps.history.load())
// #endregion use

const show = (c: Static<typeof Calculated>) => `${c.a} ${c.op} ${c.b} = ${c.result}`

export async function main(log: (line: string) => void) {
  // #region run
  const calc = await calculator.deploy()              // both pods: history comes with the calculator
  log(show(await calc.calculate({ a: 1, op: '/', b: 3 })))
  log(show(await calc.calculate({ a: 2, op: '+', b: 3 })))
  log(`history: ${(await calc.history()).map(show).join(', ')}`)
  // #endregion run
  await calc.app.close()
}
