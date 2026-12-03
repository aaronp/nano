// Underneath 10: the values a chain makes, written by hand: the contract (an interface) and an implementation of it.
import { Type } from 'typebox'
import { Value } from 'typebox/value'
import { Coord, Implementation, Nano, Op, Schema, failure, provide, success } from '@pritzlaff/nano-core'

// #region contract
const ns = Coord.namespace('acme.calc')

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Schema.define(Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() }), 'Sum')
const Calculated = Schema.define(Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() }), 'Calculated')

export const Calculator = ns.interface('Calculator', {
  calculate: Op.action(Sum, Calculated),
})
// #endregion contract

const evaluate = ({ a, op, b }: { a: number; op: '+' | '-' | '*' | '/'; b: number }) =>
  op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b

// #region builder
export const calculator = Calculator.impl(ns.implementationId('calculator'))
  .make(() => ({
    async calculate(sum) {
      if (sum.op === '/' && sum.b === 0) throw new Error('cannot divide by zero')
      return { ...sum, result: evaluate(sum) }
    },
  }))
// #endregion builder

// #region raw
export const raw = Implementation.define(ns.implementationId('raw'), {
  provides: [Calculator],
  make: () => [provide(Calculator, {
    async calculate(sum) {
      if (sum.op === '/' && sum.b === 0) return failure('invalid-input', 'division by zero')
      return success({ ...sum, result: evaluate(sum) })
    },
  })],
})
// #endregion raw

// #region chain
const chain = Nano.create('acme.calc.Calculator').action('calculate', Sum, Calculated, sum => ({ ...sum, result: evaluate(sum) }))
// #endregion chain

export async function main(log: (line: string) => void) {
  // #region check
  log(`${Calculator.coord} has ${Object.keys(Calculator.ops).join(', ')}`)
  log(`{ a: 2, op: '%', b: 3 } fits: ${Value.Check(Calculator.ops.calculate.input!, { a: 2, op: '%', b: 3 })}`)
  for (const impl of [calculator, raw]) log(`${impl.coord} provides ${impl.provides.map(i => i.coord).join(', ')}`)
  log(`a chain's calculate is the same op: ${chain.interface.ops.calculate.coord === Calculator.ops.calculate.coord}`)
  // #endregion check
}
