// Underneath 18: the Application applies a new deployment while it runs, if its deployment policy says yes.
import { Type, type Static } from 'typebox'
import { AppDeployment, Application, Nano, Pod, Provider, Registry, port, type DeploymentPolicy, type Fail, type NanoResult } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })

const invalid = (reason: string) => Object.assign(new Error(reason), { fail: { type: 'invalid-input', reason } satisfies Fail })
const calculatorChain = Nano.create('acme.calc.Calculator')
  .emit('calculated', Calculated)
  .action('calculate', Sum, Calculated, async ({ a, op, b }, { publish }) => {
    if (op === '/' && b === 0) throw invalid('division by zero')
    const done = { a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }
    await publish('calculated', done)
    return done
  })
const historyChain = Nano.create('acme.calc.History')
  .state(() => [] as Static<typeof Calculated>[])
  .action('save', Calculated, Type.Null(), (c, { state }) => { state.push(c); return null })
  .action('load', Type.Null(), Type.Array(Calculated), (_, { state }) => state)
const calculator = calculatorChain.implementation, Calculator = calculatorChain.interface
const history = historyChain.implementation, History = historyChain.interface

const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }

export async function main(log: (line: string) => void) {
  const registry = Registry.create()
  must(registry.add(Provider.define('acme.calc', [calculator, history])))
  const deployment: AppDeployment = {
    pods: { calculator: Pod.lazy(calculator) },
    runtimes: { main: { pods: ['calculator'], subscriptions: [] } },
  }
  // #region policy
  const deploymentPolicy: DeploymentPolicy = {
    isAllowed: ({ caller }) => caller === 'host' ? { approved: true } : { approved: false, reason: `${caller} may not deploy` },
  }
  const app = must(await Application.create(must(AppDeployment.assemble(deployment, registry)), { deploymentPolicy }))
  app.listen(e => { if (e.type === 'applied') log(`applied by ${e.caller}: added ${e.added.join(', ')}`) })
  // #endregion policy
  // #region apply
  const next = app.deployment()   // a copy: change it freely
  next.pods.history = Pod.lazy(history)
  next.runtimes.main!.pods.push('history')
  next.runtimes.main!.subscriptions.push({
    kind: 'pipe', from: 'calculator', source: port(Calculator, Calculator.ops.calculated), to: 'history', target: port(History, History.ops.save),
  })
  log(JSON.stringify(await app.apply(next, { caller: 'calculator' })))
  log(JSON.stringify(await app.apply(next)))
  // #endregion apply
  // #region use
  const main = app.runtime('main')
  await main.get(Calculator).calculate({ a: 2, op: '+', b: 3 })
  log(JSON.stringify(await main.get(History).load()))
  // #endregion use
  await app.close()
}
