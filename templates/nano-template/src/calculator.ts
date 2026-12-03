// The calculator: `a op b`. `calculate` publishes each result as `calculated` (the pipe saves it to the history);
// `evaluate` answers the same and publishes nothing, for views that only look (the graph). Division by zero fails.
// Results keep `precision` decimal places, the pod's config (6 unless its deployment says otherwise).
import { Nano, type Fail } from '@pritzlaff/nano-core'
import { Calculated, Precision, Sum } from './schemas.ts'
import type { Static } from 'typebox'

/** A thrown Error carrying a `fail` is that failure (here `invalid-input`), where any other throw is `threw`. */
const invalid = (reason: string) => Object.assign(new Error(reason), { fail: { type: 'invalid-input', reason } satisfies Fail })

const evaluate = ({ a, op, b }: Static<typeof Sum>, { config }: { config: Static<typeof Precision> }): Static<typeof Calculated> => {
  if (op === '/' && b === 0) throw invalid('division by zero')
  const result = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b
  return { a, op, b, result: Number(result.toFixed(config?.precision ?? 6)) }
}

// #region calculator
// #region calculator-interface
export const calculator = Nano.interface('acme.template.Calculator')
  .config(Precision, { precision: 6 })
  .emit('calculated', Calculated)                  // no source: published by calculate
  .action('evaluate', Sum, Calculated, evaluate)   // no side effects
  .action('calculate', Sum, Calculated, async (sum, ctx) => {
// #endregion calculator-interface
    const done = evaluate(sum, ctx)
    await ctx.publish('calculated', done)
    return done
  })
// #endregion calculator
