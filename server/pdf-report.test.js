const { test } = require('node:test')
const assert = require('node:assert/strict')
const { reportHtml } = require('./pdf-report')

test('PDF layout handles empty reports and missing screenshots', () => {
  const html = reportHtml({ url: 'https://example.com/', checkedAt: 'invalid', checks: [], issues: [] })
  assert.match(html, /No checks were included/)
  assert.match(html, /No issues were recorded/)
  assert.match(html, /No screenshot was available/)
  assert.match(html, /Date unavailable/)
})

test('PDF layout escapes report text and groups issues by severity', () => {
  const html = reportHtml({ url: '<script>test</script>', checks: [{ name: 'Page', status: 'Passed' }],
    issues: [{ type: 'Links', severity: 'High', description: '<broken>', fix: 'Update link' }] })
  assert.match(html, /&lt;script&gt;test&lt;\/script&gt;/)
  assert.match(html, /High \(1\)/)
  assert.match(html, /&lt;broken&gt;/)
  assert.match(html, /Update link/)
})

test('PDF includes preliminary accessibility results and findings', () => {
  const finding = { type: 'Unnamed buttons', severity: 'Medium', description: 'A button has no accessible name.', fix: 'Add button text.' }
  const html = reportHtml({ url: 'https://example.com/', checks: [], issues: [finding],
    accessibility: { score: 86, totalIssues: 1, evaluatedRules: 7, totalRules: 7, rules: [{ name: 'Unnamed buttons', status: 'Warning' }] } })
  assert.match(html, /Accessibility audit/)
  assert.match(html, /86\/100/)
  assert.match(html, /not official WCAG certification/)
  assert.match(html, /Add button text/)
})

test('PDF handles unavailable performance metrics', () => {
  const html = reportHtml({ url: 'https://example.com/', checks: [], performance: { available: false, reason: 'Page loading timed out.' } })
  assert.match(html, /Performance analysis/)
  assert.match(html, /Page loading timed out/)
})

test('PDF includes score methodology and incomplete reasons', () => {
  const html = reportHtml({ url: 'https://example.com/', checks: [], qualityScore: {
    score: null, rating: 'Incomplete', categories: { Performance: { score: null, reasons: ['Full load unavailable.'] } },
    weights: { Performance: 0.25 }, methodology: ['Performance weighs 25%.'], priorityIssues: [],
  } })
  assert.match(html, /Overall quality score/)
  assert.match(html, /Full load unavailable/)
  assert.match(html, /Performance weighs 25%/)
})

test('PDF includes labeled recommendations and escaped examples', () => {
  const html = reportHtml({ url: 'https://example.com/', checks: [], issues: [{ type: 'Form labels', severity: 'Medium' }],
    recommendations: { note: 'Generated using predefined rules.', items: [{ issueIndex: 0, type: 'Form labels', severity: 'Medium', source: 'Rules',
      why: 'A label helps users.', fix: 'Add a label.', example: '<label>Email</label>' }] } })
  assert.match(html, /Recommended Actions/)
  assert.match(html, /Recommendation \(Rules\)/)
  assert.match(html, /&lt;label&gt;Email&lt;\/label&gt;/)
})
