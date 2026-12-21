import { expect, test } from '@playwright/test'

test('embed a configured workspace, edit the menu and reopen the same document', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('https://fonts.**/*', route => route.abort())
  await page.route('**/consumer.html', route => route.fulfill({ contentType: 'text/html', body: '<main style="height:700px"></main>' }))
  await page.goto('/consumer.html')
  const mount = () => page.evaluate(async () => {
    const path = '/workspace.js'
    const { mountWorkspace } = await import(path) as typeof import('../packages/ui-workspace/src/workspace.ts')
    const result = await mountWorkspace(document.querySelector('main')!, {
      title: 'Garden', app: '/examples/typing/nano.json', storageKey: 'garden.v1.user',
      icons: { leaf: 'M1 1L20 20' }, accent: '#174433',
      profile: { name: 'Ada Green', actions: [{ id: 'logout', label: 'Sign out' }] },
      tools: ['notes'], implementations: ['nano.ui/input'], reuseOnly: ['nano.ui/input'],
      outline: { roots: ['overview', 'second'], pages: {
        overview: { title: 'Overview', meta: { icon: 'leaf' }, slots: { first: { kind: 'pod', pod: 'nano.ui/input@main/input' } } },
        second: { title: 'Second', slots: {} },
      } },
    }, { views: { 'nano.ui/input': 'nano-input' }, onAction: id => document.title = id })
    Object.assign(window, { stopWorkspace: result.close, navigationApi: result.navigation })
    return result.host.document().outline.roots
  })
  const close = () => page.evaluate(async () => { await Reflect.get(window, 'stopWorkspace')() })
  expect(await mount()).toEqual(['overview', 'second'])
  const app = page.frameLocator('iframe')
  await expect(app.locator('[data-saved="overview"] path').first()).toHaveAttribute('d', 'M1 1L20 20')
  await expect(app.locator('nano-input')).toBeVisible()
  await app.locator('[data-saved="second"] a').click()
  await expect(app.getByRole('searchbox', { name: 'Filter components' })).toBeVisible()
  await expect(app.locator('.np-body:visible')).not.toContainText('+ new')
  await app.locator('.np-body:visible').getByRole('button', { name: /input,/ }).click()
  await expect(app.locator('#ws_second nano-input')).toBeVisible()
  await app.locator('[slot=title] [data-new-workspace]').click()
  await expect(app.locator('[data-saved]')).toHaveCount(3)
  // The menu updates before hashchange has displayed the new page.
  await expect(app.getByRole('searchbox', { name: 'Filter components' })).toBeVisible()
  const custom = await page.evaluate(() => {
    const nav = Reflect.get(window, 'navigationApi')
    const custom = nav.pages().at(-1).id
    nav.openPage('second')
    return custom
  })
  await expect(app.locator('#ws_second nano-input')).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'navigationApi').openPanel('input'))
  await expect(app.locator('#ws_second nano-input')).toHaveCount(1)
  for (const placement of ['side', 'bottom']) {
    await page.evaluate(place => Reflect.get(window, 'navigationApi').openPanel('input', place), placement)
    await expect(app.locator('dialog[open] nano-input')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(app.locator('dialog nano-input')).toHaveCount(0)
  }
  await page.evaluate(id => Reflect.get(window, 'navigationApi').openPage(id), custom)
  await expect(app.getByRole('searchbox', { name: 'Filter components' })).toBeVisible()
  await page.evaluate(() => Reflect.get(window, 'navigationApi').openPanel('input'))
  await expect(app.locator('nano-input:visible')).toHaveCount(1)
  expect(await page.evaluate(id => Reflect.get(window, 'navigationApi').pages()
    .find((p: { id: string }) => p.id === id).pod, custom)).toBe('input')
  await expect(page.evaluate(() => Reflect.get(window, 'navigationApi').openPanel('missing'))).rejects.toThrow('Unavailable')
  await expect(page.evaluate(() => Reflect.get(window, 'navigationApi').openPage('missing'))).rejects.toThrow('Unknown')
  await app.getByRole('button', { name: 'Profile menu for Ada Green' }).click()
  await app.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveTitle('logout')
  await close()
  await expect(page.locator('iframe')).toHaveCount(0)
  expect(await mount()).toHaveLength(3)
  await close()
  expect(await page.evaluate(() => localStorage.getItem('nano-host.document'))).toBeNull()
  expect(errors).toEqual([])
})

test('a JSON app loads its own provider and default view relative to nano.json', async ({ page }) => {
  await page.route('https://fonts.**/*', route => route.abort())
  await page.goto('/embedded/index.html')
  const app = page.frameLocator('iframe')
  await expect(app.locator('nano-calculator')).toBeVisible()
  await app.locator('[data-saved="notes"] a').click()
  await expect(app.locator('#ws_notes notes-panel')).toBeVisible()
})

test('a bad deployment rejects the mount and removes the frame', async ({ page }) => {
  await page.route('**/consumer.html', route => route.fulfill({ contentType: 'text/html', body: '<main></main>' }))
  await page.goto('/consumer.html')
  const failure = await page.evaluate(async () => {
    const path = '/workspace.js'
    const { mountWorkspace } = await import(path)
    try {
      await mountWorkspace(document.querySelector('main'), { title: 'Unknown provider', app: {
        pods: { unknown: { implementation: 'missing/unknown', eager: true } },
        runtimes: { main: { pods: ['unknown'], subscriptions: [] } },
      } })
    } catch (error) { return String(error) }
  })
  expect(failure).toContain('missing/unknown')
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('profile submenus control the active dock and return focus on Escape', async ({ page }) => {
  await page.goto('/embedded/')
  const app = page.frameLocator('iframe')
  await page.setViewportSize({ width: 375, height: 640 })
  const avatar = app.getByRole('button', { name: /Profile menu/ })
  await expect(avatar).toBeInViewport({ ratio: 1 })
  const layout = app.getByRole('button', { name: 'Layout', exact: true })
  await expect(layout).toBeHidden()
  await avatar.click()
  await layout.click()
  await expect(app.getByRole('radio', { name: 'Dynamic' })).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(layout).toBeFocused()
  await app.getByRole('button', { name: 'Views', exact: true }).click()
  await app.getByRole('button', { name: 'Clear', exact: true }).click()
  await expect(app.locator('#workspace')).toHaveAttribute('chrome', 'focus')
  await app.getByRole('button', { name: 'Back to profile' }).click()
  await layout.click()
  await app.getByRole('radio', { name: 'Two columns' }).click()
  await expect(avatar).toHaveAttribute('aria-expanded', 'false')
})

test('registerViews loads the first panel in the frame before it opens, once per mount', async ({ page }) => {
  await page.route('**/consumer/index.html', route => route.fulfill({ contentType: 'text/html', body: '<main style="height:700px"></main>' }))
  await page.route('**/consumer/panel.js', route => route.fulfill({ contentType: 'text/javascript', body: `
    customElements.define('example-panel', class extends HTMLElement {
      connectedCallback() { this.textContent = this.target.pod }
    })
  ` }))
  await page.goto('/consumer/index.html')
  for (let i = 0; i < 2; i++) {
    const result = await page.evaluate(async () => {
      const path = '/workspace.js'
      const { mountWorkspace } = await import(path) as typeof import('../packages/ui-workspace/src/workspace.ts')
      let calls = 0
      let application
      const mounted = await mountWorkspace(document.querySelector('main')!, {
        title: 'Test', app: '/examples/typing/nano.json',
        outline: { roots: ['start'], pages: { start: { slots: { main: { kind: 'pod', pod: 'nano.ui/input@main/input' } } } } },
      }, {
        views: { 'nano.ui/input': 'example-panel' },
        async registerViews({ app, importModule }) {
          calls++
          application = app
          await importModule('./panel.js')
        },
      })
      Object.assign(window, { closeWorkspace: mounted.close })
      return { calls, sameApp: application === mounted.host.app, parentHasView: !!customElements.get('example-panel') }
    })
    expect(result).toEqual({ calls: 1, sameApp: true, parentHasView: false })
    await expect(page.frameLocator('iframe').locator('example-panel')).toHaveText('input')
    await page.evaluate(async () => { await Reflect.get(window, 'closeWorkspace')() })
  }
})

test('registration failures reject the mount and leave no frame', async ({ page }) => {
  await page.route('**/consumer.html', route => route.fulfill({ contentType: 'text/html', body: '<main></main>' }))
  await page.goto('/consumer.html')
  const result = await page.evaluate(async () => {
    const path = '/workspace.js'
    const { mountWorkspace } = await import(path) as typeof import('../packages/ui-workspace/src/workspace.ts')
    try {
      const workspace = await mountWorkspace(document.querySelector('main')!, {
        title: 'Test', app: { pods: {}, runtimes: {} },
      }, { async registerViews() { throw Error('Panel unavailable') } })
      await workspace.close()
    } catch (error) { return String(error) }
  })
  expect(result).toContain('Panel unavailable')
  await expect(page.locator('iframe')).toHaveCount(0)
})
