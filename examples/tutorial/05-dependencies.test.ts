import { expect, test } from 'bun:test'
import { main } from './05-dependencies.ts'

test('step 5: a dependency, its state, and config', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual(['1 / 3 = 0.33', '2 + 3 = 5', 'history: 1 / 3 = 0.33, 2 + 3 = 5'])
})
