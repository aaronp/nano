// The module a host imports: the `acme.template` provider (default export) and its views, by implementation.
import { Provider } from '@pritzlaff/nano-core'
import { BasicCalculator } from './basic-calculator.ts'
import { calculator } from './calculator.ts'
import { GraphCalculator } from './graph-calculator.ts'
import { history } from './history.ts'
import { hosted } from './hosted.ts'

// #region provider
export default Provider.define('acme.template', [calculator.implementation, history.implementation])
// #endregion provider
// #region views
// The views a calculator pod offers, the first its default; a host's View picker lists both.
export const views = { 'acme.template/calculator': ['nano-calculator', 'nano-graph-calculator'] }

if (!customElements.get('nano-calculator')) customElements.define('nano-calculator', hosted(BasicCalculator))
if (!customElements.get('nano-graph-calculator')) customElements.define('nano-graph-calculator', hosted(GraphCalculator))
// #endregion views
