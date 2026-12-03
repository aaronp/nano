// Underneath 17: a runtime's policy says yes or no to each message; here only the calculator may save to the history.
import { Type, type Static } from 'typebox'
import { AppDeployment, Application, Nano, Pod, PolicyRules, Provider, Registry, port, type Fail, type NanoResult, type Rule } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

const invalid = (reason: string) => Object.assign(new Error(reason), { fail: { type: 'invalid-input', reason } satisfies Fail })
const historyChain = Nano.create('acme.calc.History')
  .state(() => [] as Static<typeof Calculated>[])
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.push(c); return null })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => state)
const calculatorChain = Nano.create('acme.calc.Calculator')
  .use({ history: historyChain })
  .action('calculate', Sum, Calculated, async ({ a, op, b }, { deps }) => {
    if (op === '/' && b === 0) throw invalid('division by zero')
    const done = { a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }
    await deps.history.save(done)
    return done
  })
const calculator = calculatorChain.implementation, Calculator = calculatorChain.interface
const history = historyChain.implementation, History = historyChain.interface

const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }

export async function main(log: (line: string) => void) {
  const registry = Registry.create()
  must(registry.add(Provider.define('acme.calc', [calculator, history])))
  // #region rules
  const rules: Rule[] = [
    { allow: 'call', from: 'calculator', toPort: port(History, History.ops.save) },
    { deny: 'call', toPort: port(History, History.ops.save) },
    { allow: '*' },
  ]
  // #endregion rules
  const deployment: AppDeployment = {
    pods: { calculator: Pod.lazy(calculator), history: Pod.lazy(history) },
    runtimes: { main: { pods: ['calculator', 'history'], subscriptions: [{ kind: 'call', from: 'calculator', to: 'history' }] } },
  }
  // #region policies
  const app = must(await Application.create(must(AppDeployment.assemble(deployment, registry)), { policies: { main: PolicyRules(rules) } }))
  const main = app.runtime('main')
  log(`2 + 3 = ${(await main.get(Calculator).calculate({ a: 2, op: '+', b: 3 })).result}`)   // its save: rules[0]
  log(JSON.stringify(await app.call('main', 'history').save({ a: 1, op: '+', b: 1, result: 3 })))   // the host: rules[1]
  log(JSON.stringify(await main.get(History).load()))                                     // allowed: rules[2]
  // #endregion policies
  await app.close()
  // #region raw
  const data: AppDeployment = { ...deployment, runtimes: { main: { ...deployment.runtimes.main!, policy: { kind: 'rules', rules } } } }
  const saved = must(await Application.create(must(AppDeployment.assemble(data, registry))))
  log(JSON.stringify(await saved.call('main', 'history').save({ a: 1, op: '+', b: 1, result: 3 })))
  // #endregion raw
  await saved.close()
}
