import { test, expect } from 'bun:test'
import { Host } from '../src/index.ts'

test('an app seeds its own workspace once and leaves standalone and legacy documents alone', async () => {
  const saved = new Map([['nano-host.document', 'standalone'], ['nano-workspace.document', 'legacy']])
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v),
    removeItem: (k: string) => saved.delete(k) } as unknown as Storage
  async function open(key: string, title: string) {
    const boot = await Host.boot(storage, { base: 'https://example.org/', key,
      initial: { app: { pods: {}, runtimes: {} }, outline: { roots: ['home'], pages: { home: { title, slots: {} } } } } })
    if (!boot.ok) throw Error(boot.fail.reason)
    const h = boot.value
    try { return h.document().outline.pages.home?.title } finally { await h.app.close() }
  }
  expect(await open('account-a', 'First')).toBe('First')
  expect(await open('account-a', 'Changed')).toBe('First')
  expect(await open('account-b', 'Second')).toBe('Second')
  expect(saved.get('nano-host.document')).toBe('standalone')
  expect(saved.get('nano-workspace.document')).toBe('legacy')
  saved.set('broken', '{')
  await expect(open('broken', 'Fallback')).rejects.toThrow()
  expect(saved.get('broken')).toBe('{')
})
