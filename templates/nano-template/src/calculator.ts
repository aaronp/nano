// The calculator: `a op b`, published as `calculated`; division by zero fails.
import { Nano, type Fail } from '@pritzlaff/nano-core'
import { Calculated, Sum } from './schemas.ts'

/** A thrown Error carrying a `fail` is that failure (here `invalid-input`), where any other throw is `threw`. */
const invalid = (reason: string) => Object.assign(new Error(reason), { fail: { type: 'invalid-input', reason } satisfies Fail })

// #region calculator
// #region calculator-interface
export const calculator = Nano.interface('acme.template.Calculator')
  .emit('calculated', Calculated, async function* () {})   // published by calculate, not yielded here
  .action('calculate', Sum, Calculated, async ({ a, op, b }, ctx) => {
// #endregion calculator-interface
    if (op === '/' && b === 0) throw invalid('division by zero')
    const result = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b
    await ctx.publish(calculator.interface.ops.calculated, { a, op, b, result })
    return { a, op, b, result }
  })
// #endregion calculator
