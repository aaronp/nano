/**
 * Builds the published packages into publishable folders: `bun scripts/build-packages.ts`.
 * Each `packages/<dir>/dist/` gets the bundled ES module, `.d.ts` types, the README and LICENSE, and a package.json
 * made from the source one: exports point at the build, the version is filled in for sibling packages, and
 * typebox, lit and sibling packages become peer dependencies (other dependencies stay dependencies) so a host and what it imports share one copy.
 * Each app (APPS) gets `bin/`, `src/` (no tests), the app from packages/ui-workspace/public (without docs/), README, LICENSE and a package.json with `bin`.
 * CI publishes each `dist/` folder (`npm publish packages/<dir>/dist`).
 */
import { $ } from 'bun'
import { cpSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { APPS, PUBLISHED } from './build-packages-list'

const root = join(import.meta.dir, '..')
const REPO = { type: 'git', url: 'git+https://github.com/aaronp/nano.git' }
const PEERS = ['typebox', 'lit']

const versions = new Map<string, string>()
for (const dir of PUBLISHED) { const j = await Bun.file(join(root, 'packages', dir, 'package.json')).json(); versions.set(j.name, j.version) }

type Pkg = { name: string; version: string; description?: string; dependencies?: Record<string, string> }

for (const dir of PUBLISHED) {
  const at = join(root, 'packages', dir), out = join(at, 'dist')
  const src: Pkg = await Bun.file(join(at, 'package.json')).json()
  rmSync(out, { recursive: true, force: true })

  // the code: one ES module; dependencies stay imports
  const built = await Bun.build({ entrypoints: [join(at, 'src/index.ts')], outdir: out, format: 'esm', target: 'browser', packages: 'external', sourcemap: 'linked' })
  if (!built.success) throw new AggregateError(built.logs, `building ${src.name} failed`)

  // the types: one .d.ts per source file, with relative imports given .js (a .ts becomes .js) so every module resolution finds them
  // (sibling packages resolve to their built types, so only this package's sources are emitted)
  const paths: Record<string, string[]> = {}
  for (const d of PUBLISHED.filter(d => d !== dir)) paths[(await Bun.file(join(root, 'packages', d, 'package.json')).json()).name] = [`../${d}/dist/index.d.ts`]
  const config = join(at, 'tsconfig.build.json')
  await Bun.write(config, JSON.stringify({
    compilerOptions: { strict: true, module: 'ESNext', moduleResolution: 'bundler', target: 'ESNext', lib: ['ESNext', 'DOM'], skipLibCheck: true, types: [],
      declaration: true, emitDeclarationOnly: true, allowImportingTsExtensions: true, rootDir: 'src', outDir: 'dist', paths },
    files: ['src/index.ts'],
  }))
  try { await $`${join(root, 'node_modules/.bin/tsc')} -p ${config}` } finally { rmSync(config) }
  // (in subfolders too; `from '…'`, `import('…')` and side-effect `import '…'`)
  for (const f of readdirSync(out, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.d.ts'))) {
    const text = await Bun.file(join(out, f)).text()
    await Bun.write(join(out, f), text.replace(/(from\s+|import\s*\(|import\s+)(['"])(\.\.?\/[^'"]+?)(?<!\.js)\2/g, (_m, a, q, path) => `${a}${q}${path.replace(/\.ts$/, '')}.js${q}`))
  }

  const deps = src.dependencies ?? {}
  // siblings and the shared libraries are peers; any other dependency stays a dependency
  const peers = Object.entries(deps).filter(([k, v]) => PEERS.includes(k) || v === 'workspace:*')
  const dependencies = Object.fromEntries(Object.entries(deps).filter(([k, v]) => !PEERS.includes(k) && v !== 'workspace:*'))
  const peerDependencies = Object.fromEntries(peers.map(([k, v]) => [k, v === 'workspace:*' ? `^${versions.get(k)}` : v]))
  const pkg = {
    name: src.name, version: src.version, description: src.description, license: 'MIT', type: 'module',
    repository: { ...REPO, directory: `packages/${dir}` },
    exports: { '.': { types: './index.d.ts', import: './index.js' } }, types: './index.d.ts', module: './index.js',
    sideEffects: false, dependencies, peerDependencies, publishConfig: { access: 'public' },
  }
  await Bun.write(join(out, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  await Bun.write(join(out, 'README.md'), Bun.file(join(at, 'README.md')))
  await Bun.write(join(out, 'LICENSE'), Bun.file(join(root, 'LICENSE')))
  console.log(`built ${src.name}@${src.version} → packages/${dir}/dist`)
}

// the apps: Bun runs the .ts as shipped, so no bundle and no types; the UI is a copy of ui-workspace's built public/
// index.html is tracked, so its presence says nothing about the bundled runtime.
const workspace = join(root, 'packages/ui-workspace')
await $`bun run build`.cwd(workspace)
const publicDir = join(workspace, 'public')
const shared = await Bun.file(join(publicDir, 'shared/versions.json')).json()
for (const [name, version] of versions) {
  if (name in shared && shared[name] !== version) throw new Error(`Workspace bundles ${name}@${shared[name]}, expected ${version}`)
}
for (const dir of APPS) {
  const at = join(root, 'packages', dir), out = join(at, 'dist')
  const src = await Bun.file(join(at, 'package.json')).json()
  rmSync(out, { recursive: true, force: true })
  cpSync(join(at, 'bin'), join(out, 'bin'), { recursive: true })
  cpSync(join(at, 'src'), join(out, 'src'), { recursive: true })
  cpSync(publicDir, join(out, 'app'), { recursive: true, filter: p => p !== join(publicDir, 'docs') })
  const pkg = {
    name: src.name, version: versions.get('@pritzlaff/nano-core'), description: src.description, license: 'MIT', type: 'module',
    repository: { ...REPO, directory: `packages/${dir}` }, bin: src.bin, files: src.files, publishConfig: { access: 'public' },
  }
  await Bun.write(join(out, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  await Bun.write(join(out, 'README.md'), Bun.file(join(at, 'README.md')))
  await Bun.write(join(out, 'AGENTS.md'), Bun.file(join(at, 'AGENTS.md')))
  await Bun.write(join(out, 'LICENSE'), Bun.file(join(root, 'LICENSE')))
  console.log(`built ${src.name}@${pkg.version} → packages/${dir}/dist`)
}
