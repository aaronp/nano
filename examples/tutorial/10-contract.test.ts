import { expect, test } from 'bun:test'
import { main } from './10-contract.ts'

test('underneath 10: the contract and the builder, by hand, are what a chain makes', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual(['acme.calc.Calculator has calculate', "{ a: 2, op: '%', b: 3 } fits: false", 'acme.calc/calculator provides acme.calc.Calculator', 'acme.calc/raw provides acme.calc.Calculator', "a chain's calculate is the same op: true"])
})
