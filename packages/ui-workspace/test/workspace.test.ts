import { expect, test } from 'bun:test'
import { initialDocument } from '../src/workspace.ts'

const app = { pods: {}, runtimes: {}, modules: { garden: './garden.js' } }
const base = 'https://example.org/app/'

test('inline deployments resolve relative modules without modifying the input', async () => {
  const doc = await initialDocument({ title: 'Garden', app }, base)
  expect(doc.app.modules).toEqual({ garden: 'https://example.org/app/garden.js' })
  expect(app.modules.garden).toBe('./garden.js')
})

test('invalid home and markup in icons fail before the frame mounts', async () => {
  await expect(initialDocument({ title: 'Garden', app, home: 'missing' }, base)).rejects.toThrow('Unknown home')
  await expect(initialDocument({ title: 'Garden', app, icons: { bad: 'M0 1"/><script>' } }, base)).rejects.toThrow('Invalid workspace icon')
})
