const { test } = require('node:test')
const assert = require('node:assert/strict')
const { generateRecommendations } = require('./recommendations')

const findings = () => ({ issues: [
  { type: 'Image alt text', severity: 'Medium', description: 'Image has no alt attribute.', fix: 'Add alt text.' },
  { type: 'Broken links', severity: 'High', description: 'Internal link returned HTTP 404.', fix: 'Update link.' },
], performance: { available: false } })

test('rules prioritize actual findings without contacting a provider', async () => {
  const report = findings()
  const original = structuredClone(report)
  const result = await generateRecommendations(report, { apiKey: '', fetchImpl: () => { throw new Error('Unexpected request') } })
  assert.equal(result.mode, 'Rules')
  assert.equal(result.items[0].type, 'Broken links')
  assert.ok(result.items.every((item) => item.source === 'Rules' && item.why && item.fix))
  assert.deepEqual(report, original)
})

test('validated AI suggestions only attach to supplied findings', async () => {
  const result = await generateRecommendations(findings(), { apiKey: 'test-key', fetchImpl: async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(JSON.parse(options.body).text.format.type, 'json_schema')
    return { ok: true, json: async () => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify({ recommendations: [
      { id: 'issue-1', why: 'Visitors cannot reach the page.', fix: 'Update the link.', example: '' },
      { id: 'unknown', why: 'Unrelated', fix: 'Ignore', example: '' },
    ] }) }] }] }) }
  } })
  assert.equal(result.mode, 'Mixed')
  assert.equal(result.items.length, 2)
  assert.equal(result.items.find((item) => item.id === 'issue-1').source, 'AI')
  assert.equal(result.items.find((item) => item.id === 'issue-0').source, 'Rules')
})

test('provider failures and refusals fall back to rules', async () => {
  for (const fetchImpl of [async () => { throw new Error('timeout') }, async () => ({ ok: false }),
    async () => ({ ok: true, json: async () => ({ status: 'incomplete' }) })]) {
    const result = await generateRecommendations(findings(), { apiKey: 'test-key', fetchImpl })
    assert.equal(result.mode, 'Rules')
    assert.ok(result.items.every((item) => item.source === 'Rules'))
    assert.match(result.note, /unavailable/)
  }
})

test('clean reports do not request or invent recommendations', async () => {
  const result = await generateRecommendations({ issues: [] }, { apiKey: 'test-key', fetchImpl: () => { throw new Error('Unexpected request') } })
  assert.deepEqual(result.items, [])
})

test('incomplete checks do not claim confirmed defects', async () => {
  const result = await generateRecommendations({ issues: [
    { type: 'Broken links', severity: 'Low', description: 'Broken links could not be completed.', fix: 'Retry the check.' },
  ] }, { apiKey: '' })
  assert.match(result.items[0].why, /incomplete check/)
  assert.equal(result.items[0].fix, 'Retry the check.')
})
