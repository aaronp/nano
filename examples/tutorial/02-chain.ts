// Step 2: the calculator as a Nano chain: its contract (schemas in, schemas out) and its code, deployed and called.
import { Type } from 'typebox'
import { Nano } from '@pritzlaff/nano-core'

// #region chain
const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

export const calculator = Nano.create('acme.calc.Calculator')
  .action('calculate', Sum, Calculated, ({ a, op, b }) =>
    ({ a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }))
// #endregion chain

export async function main(log: (line: string) => void) {
  // #region call
  const calc = await calculator.deploy()
  const { result } = await calc.calculate({ a: 2, op: '+', b: 3 })   // typed: the input and the result are Sum and Calculated
  log(`2 + 3 = ${result}`)
  const c = await calc.calculate({ a: 6, op: '*', b: 7 })
  log(`${c.a} ${c.op} ${c.b} = ${c.result}`)
  // #endregion call
  // #region checked
  try { await calc.calculate({ a: 1, op: '%', b: 2 } as never) }   // '%' is not an Operator: refused before the handler runs
  catch (e) { log((e as Error).message.split(':')[0]!) }
  // #endregion checked
  // #region values
  log(`${calculator.interface.coord}, made by ${calculator.implementation.coord}`)
  // #endregion values
  await calc.app.close()
}
