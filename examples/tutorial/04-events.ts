// Step 4: events. The calculator publishes each result; a clock yields its own ticks. Whoever listens hears them.
import { Type } from 'typebox'
import { Nano } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

// #region emit
export const calculator = Nano.create('acme.calc.Calculator')
  .emit('calculated', Calculated)                     // an event, published by the action below
  .action('calculate', Sum, Calculated, async ({ a, op, b }, { publish }) => {
    const done = { a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }
    await publish('calculated', done)                  // typed: the name is one of this chain's events, the data fits it
    return done
  })
// #endregion emit

// #region source
export const clock = Nano.create('acme.clock.Clock')
  .emit('tick', Type.Number(), async function* () { for (let n = 1; n <= 3; n++) yield n })   // started when the pod is built
  .action('start', Type.Null(), Type.Null(), () => null)
// #endregion source

export async function main(log: (line: string) => void) {
  // #region listen
  const calc = await calculator.deploy()
  const heard = calc.calculated()                     // hears every event from this line on
  await calc.calculate({ a: 2, op: '+', b: 3 })
  await calc.calculate({ a: 6, op: '*', b: 7 })
  let n = 0
  for await (const c of heard) { log(`heard ${c.a} ${c.op} ${c.b} = ${c.result}`); if (++n === 2) break }
  // #endregion listen
  await calc.app.close()

  const ticks = await clock.deploy()
  const each = ticks.tick()
  await ticks.start()                                 // builds the pod: its source starts
  for await (const t of each) { log(`tick ${t}`); if (t === 3) break }
  await ticks.app.close()
}
