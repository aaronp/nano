import { expect, test } from 'bun:test'
import { main } from './03-failures.ts'

test('step 3: a failure is a type and a reason', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual(['1 / 0 failed: invalid-input, division by zero', '1e+308 * 10 failed: threw, the result is too large'])
})
