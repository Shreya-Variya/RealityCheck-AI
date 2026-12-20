const { test } = require('node:test')
const assert = require('node:assert/strict')
const { scoreQuality } = require('./quality-score')

function completeReport() {
  return {
    checks: ['Page loading', 'Broken links', 'Browser console'].map((name) => ({ name, status: 'Passed' })),
    accessibility: { rules: [{ name: 'Labels', severity: 'Medium', status: 'Passed', count: 0 }] },
    performance: { available: true, loadCompleted: true, loadMs: 1000, slowResourceCount: 0, failedRequestCount: 0 },
    issues: [],
  }
}

test('quality score applies weighted severity and performance penalties', () => {
  const report = completeReport()
  assert.equal(scoreQuality(report).score, 100)
  report.checks[1].status = 'Failed'
  report.checks[2].status = 'Failed'
  report.accessibility.rules[0] = { name: 'Labels', severity: 'Medium', status: 'Warning', count: 3 }
  Object.assign(report.performance, { loadMs: 4500, slowResourceCount: 2, failedRequestCount: 1 })
  const quality = scoreQuality(report)
  assert.equal(quality.categories.Functionality.score, 65)
  assert.equal(quality.categories.Accessibility.score, 70)
  assert.equal(quality.categories.Performance.score, 55)
  assert.equal(quality.score, 64)
  assert.equal(quality.rating, 'Needs Improvement')
})

test('unavailable checks do not earn points', () => {
  const report = completeReport()
  report.checks[1].complete = false
  report.accessibility.rules[0].status = 'Incomplete'
  report.performance.loadCompleted = false
  const quality = scoreQuality(report)
  assert.equal(quality.score, null)
  assert.equal(quality.rating, 'Incomplete')
  assert.ok(Object.values(quality.categories).every((category) => category.score === null && category.reasons.length))
})
