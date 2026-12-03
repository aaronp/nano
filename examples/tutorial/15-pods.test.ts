import { expect, test } from 'bun:test'
import { main } from './15-pods.ts'

test('underneath 15: an eager pod is built at once, a lazy one on its first call; a config off its schema is refused', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual([
    'built a calculator',
    'created',
    'fine: 1 / 3 = 0.333333',
    'built a calculator',
    'rounded: 1 / 3 = 0.33',
    'pod rounded: config does not fit Precision',
    '{"implementation":"acme.calc/calculator","config":{"precision":2},"eager":false}',
  ])
})
