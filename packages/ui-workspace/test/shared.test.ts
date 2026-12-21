// The host's shared libraries: split modules an imported package reaches through the page's import map, one copy each.
import { expect, test } from 'bun:test'
import { $ } from 'bun'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { SHARED } from '../src/shared/specifiers.ts'

const root = join(import.meta.dir, '..'), pub = join(root, 'public')

test('the build writes a module per shared specifier, the import map names each, and lit is defined once', async () => {
  await $`bun run build`.cwd(root).quiet()
  // WebKit 26.0 freezes on this large entry with top-level await. Check the
  // emitted bundle (including transitive imports) with a format that rejects
  // top-level await. Nothing from this check is written or shipped.
  await Bun.build({ entrypoints: [join(pub, 'main.js')], external: ['*'], format: 'cjs', throw: true })
  const html = await Bun.file(join(pub, 'index.html')).text()
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)![1]!).imports as Record<string, string>
  // nano-ui is the bundle the host loads as its nano.ui provider (bundle/nano-ui.js), named beside the shared ones
  expect(map['@pritzlaff/nano-ui']).toBe('./bundle/nano-ui.js')
  delete map['@pritzlaff/nano-ui']
  expect(Object.keys(map).sort()).toEqual(SHARED.map(s => s.specifier).sort())
  for (const { specifier, file } of SHARED) {
    expect(map[specifier]).toBe(`./shared/${file}.js`)
    expect(await Bun.file(join(pub, 'shared', `${file}.js`)).exists()).toBe(true)
  }
  expect(html.indexOf('type="importmap"')).toBeLessThan(html.indexOf('type="module"'))   // the map comes first
  const versions = await Bun.file(join(pub, 'shared', 'versions.json')).json()
  for (const p of ['@pritzlaff/nano-core', '@pritzlaff/nano-elements', 'lit', 'typebox']) expect(versions[p]).toMatch(/^\d+\.\d+\.\d+/)
  const js = [...readdirSync(pub, { recursive: true })].map(String).filter(f => f.endsWith('.js') && !f.includes('/_nano/'))   // a home-origin frame page vendors its own runtime
  const defining = []
  for (const f of js) if ((await Bun.file(join(pub, f)).text()).includes('litHtmlVersions')) defining.push(f)   // lit-html records itself in this global, once per copy
  expect(defining.length).toBe(1)
  // default exports carry through too (typebox's Type and Value are also its defaults)
  expect((await import(join(pub, 'shared', 'typebox.js'))).default).toBeDefined()
  expect((await import(join(pub, 'shared', 'typebox-value.js'))).default).toBeDefined()
}, 60000)
