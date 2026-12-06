// Step 3: failures. A throw fails the call; an Error carrying `fail` chooses the failure's type.
import { Type } from 'typebox'
import { Nano, type Fail } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

// #region failures
/** An Error carrying `fail` is that failure; any other throw is `threw`, with the error's message. */
const invalid = (reason: string) => Object.assign(new Error(reason), { fail: { type: 'invalid-input', reason } satisfies Fail })

export const calculator = Nano.create('acme.calc.Calculator')
  .action('calculate', Sum, Calculated, ({ a, op, b }) => {
    if (op === '/' && b === 0) throw invalid('division by zero')
    const result = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b
    if (!Number.isFinite(result)) throw new Error('the result is too large')
    return { a, op, b, result }
  })
// #endregion failures

export async function main(log: (line: string) => void) {
  const calc = await calculator.deploy()
  // #region catch
  for (const sum of [{ a: 1, op: '/', b: 0 }, { a: 1e308, op: '*', b: 10 }] as const) {
    try { await calc.calculate(sum) }
    catch (e) {
      const { type, reason } = (e as Error & { fail: Fail }).fail   // the client throws an Error carrying the failure
      log(`${sum.a} ${sum.op} ${sum.b} failed: ${type}, ${reason}`)
    }
  }
  // #endregion catch
  await calc.app.close()
}
