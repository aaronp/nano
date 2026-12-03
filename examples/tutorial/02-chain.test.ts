import { expect, test } from 'bun:test'
import { main } from './02-chain.ts'

test('step 2: a chain deploys and its client is typed and checked', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual(['2 + 3 = 5', '6 * 7 = 42', 'invalid-input', 'acme.calc.Calculator, made by acme.calc/calculator'])
})
