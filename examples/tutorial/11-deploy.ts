// Underneath 11: what `.deploy()` does, by hand: a Registry of what can be made, a deployment as data, the Application.
import { Type } from 'typebox'
import { AppDeployment, Application, Nano, Pod, Provider, Registry, type Fail, type NanoResult } from '@pritzlaff/nano-core'

const Operator = Type.Union([Type.Literal('+'), Type.Literal('-'), Type.Literal('*'), Type.Literal('/')])
const Sum = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number() })
const Calculated = Type.Object({ a: Type.Number(), op: Operator, b: Type.Number(), result: Type.Number() })
const invalid = (reason: string) => Object.assign(new Error(reason), { fail: { type: 'invalid-input', reason } satisfies Fail })

const calculator = Nano.create('acme.calc.Calculator')
  .action('calculate', Sum, Calculated, ({ a, op, b }) => {
    if (op === '/' && b === 0) throw invalid('division by zero')
    return { a, op, b, result: op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b }
  })

const must = <T>(r: NanoResult<T>): T => { if (!r.ok) throw new Error(r.fail.reason); return r.value }

export async function main(log: (line: string) => void) {
  // #region registry
  const registry = Registry.create()   // what can be made: providers, each a namespace's implementations
  must(registry.add(Provider.define('acme.calc', [calculator.implementation])))
  for (const p of registry.manifest().providers) log(`provider ${p.coord}: ${p.implementations.join(', ')}`)
  // #endregion registry
  // #region deployment
  const deployment: AppDeployment = {   // what runs: plain data, as a nano.json saves it
    pods: { calculator: Pod.lazy(calculator.implementation) },
    runtimes: { main: { pods: ['calculator'], subscriptions: [] } },
  }
  const app = must(await Application.create(must(AppDeployment.assemble(deployment, registry))))
  // #endregion deployment
  // #region typed
  const { result } = await app.runtime('main').get(calculator.interface).calculate({ a: 2, op: '+', b: 3 })
  log(`2 + 3 = ${result}`)
  // #endregion typed
  // #region results
  const calc = app.call('main', 'calculator')   // each call's result value, as it is: never thrown
  log(JSON.stringify(await calc.calculate({ a: 2, op: '+', b: 3 })))
  log(JSON.stringify(await calc.calculate({ a: 1, op: '/', b: 0 })))
  // #endregion results
  await app.close()
}
