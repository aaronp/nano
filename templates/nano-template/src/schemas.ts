// The schemas the two pods share. `Calculated` is both the calculator's event and the history's `save` input, on
// purpose: an event whose data has the same schema as an action's input can be piped to it.
import { Type } from 'typebox'
import { Schema } from '@pritzlaff/nano-core'

// #region schemas
const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
export const Sum = Schema.define(Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() }), 'Sum')
export const Calculated = Schema.define(Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() }), 'Calculated')
/** The calculator's config: how many decimal places a result keeps. Absent (a deployment saved before the calculator
 *  had one) is 6. */
export const Precision = Schema.define(Type.Union([Type.Object({ precision: Type.Integer({ minimum: 0, maximum: 100 }) }), Type.Undefined()]), 'Precision')
// #endregion schemas
