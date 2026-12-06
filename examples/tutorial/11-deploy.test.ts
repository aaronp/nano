import { expect, test } from 'bun:test'
import { main } from './11-deploy.ts'

test('underneath 11: what .deploy() does, by hand', async () => {
  const lines: string[] = []
  await main(l => lines.push(l))
  expect(lines).toEqual(['provider acme.calc: acme.calc/calculator', '2 + 3 = 5', '{"ok":true,"value":{"a":2,"op":"+","b":3,"result":5}}', '{"ok":false,"fail":{"type":"invalid-input","reason":"division by zero"}}'])
})
