import { expect, test } from 'bun:test'
import { main } from './04-events.ts'

test('step 4: events, published by an action or yielded by a source', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual(['heard 2 + 3 = 5', 'heard 6 * 7 = 42', 'tick 1', 'tick 2', 'tick 3'])
})
