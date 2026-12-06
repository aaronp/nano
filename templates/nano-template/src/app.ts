// The app: the calculator and the history, placed as pods and connected: each `calculated` is piped to `save`.
// `app.provider` is what a host loads (src/index.ts's default export); `nanoJson()` is the built dist/nano.json.
import { Nano } from '@pritzlaff/nano-core'
import { calculator } from './calculator.ts'
import { history } from './history.ts'

// #region app
export const app = Nano.app('acme.template')
  .use({ calculator, history })
  .subscribe(calculator.events.calculated.andThen(history.actions.save))
// #endregion app

/** The app's nano.json: its deployment, with its module (`acme.template`) at `module`. */
export const nanoJson = (module = './index.js') => ({ ...structuredClone(app.deployment), modules: { 'acme.template': module } })
