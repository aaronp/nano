// The View picker's options: every tag an implementation offers (a views list), then the generic view.
import { expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register()
const { viewTags } = await import('../src/dock/page-pods.ts')

const host = (isolation?: string) => ({
  data: () => ({ pods: { p: { implementation: 'acme/x', eager: false, ...(isolation && { isolation }) } }, runtimes: {} }),
  defaults: () => ({ 'acme/x': ['x-a', 'x-b'] }),
}) as never

test('a views list: every tag offered, then nano-pod-view', () => {
  expect(viewTags(host(), 'p', 'acme/x')).toEqual(['x-a', 'x-b', 'nano-pod-view'])
  expect(viewTags(host('sandbox'), 'p', 'acme/x')).toEqual(['nano-sandboxed', 'x-a', 'x-b', 'nano-pod-view'])
})
