import { defineConfig } from 'vitepress'
import { readFile } from 'node:fs/promises'
import { join, normalize, sep } from 'node:path'

// Dev only: the playground frame imports the host's built shared modules from `<base>../shared/`.
const shared = join(__dirname, '../../packages/ui-workspace/public/shared')
const serveShared = {
  name: 'nano-shared',
  configureServer: (server: { middlewares: { use: (p: string, h: (req: { url?: string }, res: any, next: () => void) => void) => void } }) => {
    server.middlewares.use('/shared', async (req, res, next) => {
      try {
        const file = normalize(join(shared, (req.url ?? '').split('?')[0]))
        if (!file.startsWith(shared + sep)) throw new Error('outside')
        const body = await readFile(file)
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Content-Type', 'text/javascript')
        res.end(body)
      } catch { res.statusCode = 404; res.end('Not found') }
    })
  },
}

const learn = [['01-plain', 'Plain TypeScript'], ['02-chain', 'A chain'], ['03-failures', 'Failures'], ['04-events', 'Events'],
  ['05-dependencies', 'Dependencies, state and config'], ['06-connections', 'Connections'],
  ['07-view', 'A view'], ['08-host', 'In the host'], ['09-packaging', 'Packaging']]
const underneath = [['10-contract', 'The contract and the builder'], ['11-deploy', 'What .deploy() does'], ['12-swap', 'Swapping by call edge'],
  ['13-pipe', 'A pipe, by hand'], ['14-context', 'NanoContext'], ['15-pods', 'Pods'], ['16-isolation', 'Isolation'], ['17-policies', 'Policies'],
  ['18-application', 'The Application'], ['19-gateway', 'An app gateway']]
const recipes = ['pipeline', 'host-pods', 'deploying-pods', 'listening-view', 'component-over-contract']
const title = (s: string) => (s[0].toUpperCase() + s.slice(1)).replace(/-/g, ' ')

export default defineConfig({
  title: 'nano',
  base: process.env.DOCS_BASE ?? '/docs/',
  vite: { plugins: [serveShared] },
  outDir: '../packages/ui-workspace/public/docs',
  themeConfig: {
    search: { provider: 'local' },
    sidebar: [
      { text: 'At a glance', link: '/at-a-glance' },
      { text: 'Learn', items: learn.map(([page, text]) => ({ text, link: `/learn/${page}` })) },
      { text: 'Underneath', items: underneath.map(([page, text]) => ({ text, link: `/underneath/${page}` })) },
      { text: 'Recipes', items: recipes.map(r => ({ text: title(r), link: `/recipes/${r}` })) },
    ],
  },
})
