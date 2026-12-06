/**
 * Builds dist/<name>/ for each example: `bun scripts/build.ts`.
 * - <key>.js: each module's entry, with the nano packages, lit and typebox left as bare imports for the host's import map;
 * - nano.json: the example's own, its `modules` rewritten to name those files (./<key>.js);
 * - a module several examples share (`example.kv`) is built once, to dist/kv/, and named there (../kv/<key>.js), so
 *   one host can import those examples side by side: one provider, one URL.
 * - every bundle ends `export const built = { '@pritzlaff/nano-core': '<version>' }`, the nano-core it was built with.
 * With PUBLIC_URL set (`https://owner.github.io/repo/`), `modules` are absolute: `${PUBLIC_URL}examples/<name>/<key>.js`
 * (the shared kv `${PUBLIC_URL}examples/kv/example.kv.js`), where ui-workspace's build puts them in public/; a downloaded
 * nano.json then loads from anywhere.
 * - the template (templates/nano-template) is built as an example too, to dist/template/;
 * - dist/nano.json: every example in one file (scripts/combine.ts; a pod or module clash fails the build), its `main`
 *   runtime renamed acme.template.main. `bun scripts/build.ts <outdir>` builds elsewhere than dist/.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { combine } from './combine.ts'
import { framePage } from './frame.ts'
import { version } from '../../packages/nano/package.json'

/** example name -> (module key -> entry file, relative to examples/); `kv` is the shared folder, no example. */
export const EXAMPLES: Record<string, Record<string, string>> = {
  kv: { 'example.kv': 'kv/memory.ts' },
  todo: { 'example.todo': 'todo/index.ts' },
  chat: { 'example.messaging': 'chat/messaging/kv.ts', 'example.chat': 'chat/index.ts' },
  auth: { 'example.auth': 'auth/index.ts' },
  originkey: { 'example.originkey': 'originkey/index.ts' },
  drift: { 'example.drift': 'drift/index.ts' },
  raft: { 'example.raft': 'raft/index.ts' },
  template: { 'acme.template': '../templates/nano-template/src/index.ts' },
}
/** An example's nano.json when it is not <name>/nano.json (the template's is made by its app); runtimes renamed in the combined file. */
const SOURCE: Record<string, () => Promise<any>> = { template: () => imported('../templates/nano-template/src/app.ts').then(m => m.nanoJson()) }
/** Imports a module from outside the workspace (the template is not one): bundled with the libraries left bare, into
 *  examples/node_modules/.cache, so they resolve through this workspace's node_modules. */
async function imported(entry: string) {
  const outdir = join(import.meta.dir, '..', 'node_modules/.cache/examples-build')
  rmSync(outdir, { recursive: true, force: true })
  const out = await Bun.build({ entrypoints: [join(import.meta.dir, '..', entry)], outdir, format: 'esm', target: 'bun',
    naming: `[name]-${Date.now()}.js`, external: ['@pritzlaff/*', 'lit', 'lit/*', 'typebox', 'typebox/*'] })
  if (!out.success) throw new AggregateError(out.logs, `build failed: ${entry}`)
  return import(out.outputs[0]!.path)
}
const RENAME: Record<string, Record<string, string>> = { template: { main: 'acme.template.main' } }
const SHARED: Record<string, string> = { 'example.kv': '../kv/example.kv.js' }

const root = join(import.meta.dir, '..'), dist = process.argv[2] ? resolve(process.argv[2]) : join(root, 'dist'), PUBLIC_URL = process.env.PUBLIC_URL
const footer = `export const built = ${JSON.stringify({ '@pritzlaff/nano-core': version })}`
rmSync(dist, { recursive: true, force: true })
const all: Record<string, Parameters<typeof combine>[0][string]> = {}
for (const [name, entries] of Object.entries(EXAMPLES)) {
  const outdir = join(dist, name), modules: Record<string, string> = {}
  for (const [key, entry] of Object.entries(entries)) {
    const built = await Bun.build({
      entrypoints: [join(root, entry)], outdir, format: 'esm', target: 'browser', minify: true, naming: `${key}.js`, footer,
      external: ['@pritzlaff/nano-core', '@pritzlaff/nano-elements', '@pritzlaff/nano-ui', 'lit', 'lit/*', 'typebox', 'typebox/*'],
    })
    if (!built.success) throw new AggregateError(built.logs, `build failed: ${name}/${key}`)
    modules[key] = `./${key}.js`
  }
  if (name === 'kv') continue
  const source = await (SOURCE[name]?.() ?? Bun.file(join(root, name, 'nano.json')).json())
  for (const key of Object.keys(source.modules ?? {})) modules[key] ??= SHARED[key] ?? (() => { throw new Error(`${name}/nano.json: no build for module ${key}`) })()
  if (PUBLIC_URL) for (const k in modules) modules[k] = new URL(modules[k]!, new URL(`examples/${name}/`, PUBLIC_URL)).href
  // a provider with home-origin pods serves its own frame page (frame.ts), named in `frames` like a module
  const frames: Record<string, string> | undefined = source.frames && Object.fromEntries(Object.keys(source.frames).map(k =>
    [k, PUBLIC_URL ? new URL('frame.html', new URL(`examples/${name}/`, PUBLIC_URL)).href : './frame.html']))
  if (frames) await framePage(outdir)
  writeFileSync(join(outdir, 'nano.json'), JSON.stringify({ ...source, modules, ...(frames && { frames }) }, null, 2) + '\n')
  // in dist/nano.json, a module file is under <name>/ (or kv/); with PUBLIC_URL it is absolute already
  const from = (m: string) => (PUBLIC_URL ? m : `.${new URL(m, `file:///${name}/`).pathname}`)
  const to = (id: string) => RENAME[name]?.[id] ?? id
  all[name] = { ...source, modules: Object.fromEntries(Object.entries(modules).map(([k, m]) => [k, from(m)])),
    ...(frames && { frames: Object.fromEntries(Object.entries(frames).map(([k, m]) => [k, from(m)])) }),
    runtimes: Object.fromEntries(Object.entries(source.runtimes).map(([id, r]) => [to(id), r])),
    layout: source.layout && { ...source.layout, slots: source.layout.slots?.map((s: { runtime: string }) => ({ ...s, runtime: to(s.runtime) })) } }
}
writeFileSync(join(dist, 'nano.json'), JSON.stringify(combine(all), null, 2) + '\n')
console.log(`built dist/ (${Object.keys(EXAMPLES).join(', ')}; all of them in nano.json)`)
