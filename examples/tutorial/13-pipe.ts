// Underneath 13: a pipe, by hand. The calculator publishes `calculated`; a pipe in the deployment carries each to `save`.
import { Type, type Static } from 'typebox'
import { AppDeployment, Application, Nano, Pod, Provider, Registry, port, type NanoResult } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

// #region chains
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
// #endregion chains

const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }

export async function main(log: (line: string) => void) {
  const registry = Registry.create()
  must(registry.add(Provider.define('acme.calc', [calculator.implementation, history.implementation])))
  const { calculated } = calculator.interface.ops, { save, load } = history.interface.ops
  // #region pipe
  const pipe = (target: string) => ({   // what calculator.events.calculated.andThen(history.actions.save) writes
    kind: 'pipe' as const, from: 'calculator', source: port(calculator.interface, calculated), to: 'history', target,
  })
  const deployment = (target: string): AppDeployment => ({
    pods: { calculator: Pod.lazy(calculator.implementation), history: Pod.lazy(history.implementation) },
    runtimes: { main: { pods: ['calculator', 'history'], subscriptions: [pipe(target)] } },
  })
  const app = must(await Application.create(must(AppDeployment.assemble(deployment(port(history.interface, save)), registry))))
  // #endregion pipe
  // #region use
  const main = app.runtime('main')
  await main.get(calculator.interface).calculate({ a: 2, op: '+', b: 3 })
  await main.get(calculator.interface).calculate({ a: 6, op: '*', b: 7 })
  log(JSON.stringify(await main.get(history.interface).load()))
  // #endregion use
  await app.close()
  // #region refused
  const refused = AppDeployment.assemble(deployment(port(history.interface, load)), registry)
  if (!refused.ok) log(refused.fail.reason)
  // #endregion refused
}
