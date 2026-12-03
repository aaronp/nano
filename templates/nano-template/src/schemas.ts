// The schemas the two pods share. `Calculated` is both the calculator's event and the history's `save` input, on
// purpose: an event whose data has the same schema as an action's input can be piped to it.
import { Type } from 'typebox'
import { Schema } from '@pritzlaff/nano-core'

// #region schemas
const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
export const Sum = Schema.define(Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() }), 'Sum')
export const Calculated = Schema.define(Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() }), 'Calculated')
// #endregion schemas
