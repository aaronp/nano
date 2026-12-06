# AGENTS.md

How to work in this repository: a provider of pods for nano apps, with a view each. `README.md` is the reference;
this file is what to do, and what not to.

## The shape

- **A pod** (`src/<thing>.ts`): one `Nano` chain is its contract and its code,
  `Nano.create('acme.template.<Thing>').use({ other }).state(() => init).config(Schema, value).emit('event', Data).action('op', In, Out, (input, { state, config, deps, ...ctx }) => out)`;
  `.interface` is the contract (for views), `.implementation` the code (at `acme.template/<thing>`); `.actions.<op>` /
  `.events.<op>` are handles to its ops, for connecting it in the app.
  Shared schemas live in `src/schemas.ts` (`Schema.define(Type…, label?)`). `.config(Schema, value)` is the pod's config:
  handlers get `config`, `.deploy()` uses `value`, and a host's deployment may give each pod its own.
  `.state(init)` runs once per build; a handler's value is its success, a throw its failure (`threw`; an Error carrying
  `fail`, as `src/calculator.ts` does, is that failure). An `.emit('event', Data)` with no source is published by a handler, `ctx.publish('event', data)`, declared above it
  (an `.emit` with an `async function*` source yields its own);
  clean up in `ctx.addOnCloseListener`.
- **A host** loads it all with `await Application.load(new URL('./nano.json', import.meta.url))`, then `app.get(Iface)`
  (`app.resolve(Iface)` says which pod it found, or why not).
- **A view** (`src/<name>.ts`): a Lit element over a contract, taking typed clients as properties
  (`declare calc?: Interface.Type<typeof calculator.interface>`); no logic the pod could hold. Define it as
  `hosted(View)` (`src/hosted.ts`), which turns a host's `target` into those clients.
- **The app** (`src/app.ts`): `Nano.app('acme.template').use({ a, b }).subscribe(a.events.x.andThen(b.actions.y))`
  places the pods (named by key) and connects them: `.andThen(handle)` is a pipe, `.andThen(fn)` a mapper pod between
  (typed from one op's output to the next one's input; the function is compiled into the module). Its `.provider` is the
  module's default export; `nanoJson()` (its `.deployment` plus `modules`) is what the build writes as `dist/nano.json`.
  Never write `nano.json` or port strings by hand.
- **The module** (`src/index.ts`): `export default app.provider`, `export const views = { '<impl coord>': ['<default tag>', '<other tag>'] }` (or one tag), and `customElements.define` for each tag.

`src/calculator.ts`, `history.ts`, `basic-calculator.ts`, `graph-calculator.ts` and `hosted.ts` are the worked examples. Copy their shape.

## Commands

```sh
bun install
bun test          # must pass before you're done
bun run build     # dist/: index.js, nano.json
bun run serve     # build and serve dist/ at http://localhost:4000, to import into a host
bun run test-nano # build, then try dist/nano.json in the nano app (a save there is scratch: the app is code; node_modules/@pritzlaff/nano-app/AGENTS.md)
```

## Adding a pod

1. `src/<thing>.ts`, a `Nano` chain. To pipe an event into an action, give them one schema (the same `Schema.define`
   value, in `src/schemas.ts`) or make the action's input `Type.Unknown()`.
2. Its test in `test/pods.test.ts`: run the app with `test/app.ts`'s `open()`, call the pod
   (`app.call('main', '<pod>')`), and check results. Give a config schema if the pod takes one (hosts pass untrusted values).
3. A view and a test in `test/views.test.ts`: mount the tag with a plain object as its client (or a `target`, for the
   host path), click and type (happy-dom is preloaded by `bunfig.toml`), and check the page.
4. `src/app.ts`: add it to `.use({ … })` and connect it with `.subscribe(...)`; `src/index.ts`: `views` and the tag list.

Removing the examples: delete their files, tests, their keys and flows in `src/app.ts`, and their views together.

## Rules

- **Imports.** The host provides `@pritzlaff/nano-core`, `nano-elements`, `nano-ui`, `lit` and `typebox` (and their
  subpaths). Anything else gets bundled into `dist/index.js`; keep that small, and don't add a second copy of lit or typebox.
- **A view depends on no host.** Only its typed clients; `hosted` is the one place that reads `target`.
- **Styles.** Use `--nano-*` tokens, always with a fallback, never hard-coded colours or fonts alone. Start from `base` and `kit`
  and the kit's elements before writing CSS or widgets of your own.
- **No `<form>` submit.** A host may run a view in a sandboxed iframe, where forms are blocked: act on a button's click and on Enter.
- **Accessibility.** Label inputs (`aria-label` or a `<label>`), use real `<button>`s, keep keyboard use working.
- **Don't edit** `dist/` (built).
- **Don't change** a released interface's op names or schemas without a new major version: saved `nano.json`s name them.
- Keep files small and focused, and comment what a thing is for, not how it works.

## Done means

`bun test` passes, `bun run build` succeeds, and importing `dist/nano.json` (`bun run serve`) into a host shows the pods working.
