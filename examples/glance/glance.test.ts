import { expect, test } from 'bun:test'
import { main } from './glance.ts'

test('at a glance prints what the docs say it prints', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual([
    '2 + 3 = 5',
    'total: 13',
    'invalid-input',
    'calculator, history',
    'acme.calc.Calculator',
    '{"sum":7,"count":2}',
    'audit, calculator, desk, history',
    'tick 1', 'tick 2', 'tick 3',
    '["sum 5"]',
    'adder, ledger, adderAddToLedgerWrite',
  ])
})
