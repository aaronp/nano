// The module a host imports: the `acme.template` provider (default export) and its views, by implementation.
import { Provider } from '@pritzlaff/nano-core'
import { calculator } from './calculator.ts'
import { CalculatorView } from './calculator-view.ts'
import { history } from './history.ts'

// #region provider
export default Provider.define('acme.template', [calculator.implementation, history.implementation])
// #endregion provider
// #region views
export const views = { 'acme.template/calculator': 'nano-calculator' }

if (!customElements.get('nano-calculator')) customElements.define('nano-calculator', CalculatorView)
// #endregion views
