import { expect, test } from 'bun:test'
import { main } from './06-connections.ts'

test('step 6: an app connects chains by pipes and a mapper', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual(['2 + 3 = 5', 'history: 2 + 3 = 5', 'log: 2 + 3 = 5', 'pods: calculator, history, log, calculatorCalculateToLogWrite'])
})
