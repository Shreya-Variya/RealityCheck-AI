const { test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const { app } = require('./index')
const { runCheck } = require('./checks')

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)))
}

function close(server) {
  return new Promise((resolve) => server.close(resolve))
}

test('API rejects malformed URLs', async () => {
  const server = http.createServer(app)
  const base = await listen(server)
  try {
    for (const url of ['invalid', '', null, 'ftp://example.com/']) {
      const response = await fetch(`${base}/api/check`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }),
      })
      assert.equal(response.status, 400)
      assert.match((await response.json()).error, /valid HTTP or HTTPS/)
    }
  } finally {
    await close(server)
  }
})

test('browser checks return real page evidence', { timeout: 60000 }, async () => {
  const fixture = http.createServer((req, res) => {
    if (req.url === '/missing') { res.writeHead(404); return res.end('Missing') }
    res.setHeader('Content-Type', 'text/html')
    res.end('<!doctype html><title>Fixture</title><img src="/photo"><a href="/missing">Missing page</a><a href="https://example.com/">External</a><script>console.error("Fixture console error")</script>')
  })
  const api = http.createServer(app)
  const target = await listen(fixture)
  const base = await listen(api)
  try {
    const response = await fetch(`${base}/api/check`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: target }),
    })
    assert.equal(response.status, 200)
    const report = await response.json()
    const checks = Object.fromEntries(report.checks.map((check) => [check.name, check]))
    assert.equal(checks['Page loading'].status, 'Passed')
    assert.equal(checks['Image alt text'].status, 'Warning')
    assert.equal(checks['Broken links'].status, 'Failed')
    assert.equal(checks['Browser console'].status, 'Failed')
    assert.match(checks['Broken links'].description, /1 of 1 internal links/)
    assert.equal(report.summary.Failed, 2)
    assert.equal(report.summary.Warning, 2)
    for (const status of ['Passed', 'Failed', 'Warning']) {
      assert.equal(report.summary[status], report.checks.filter((check) => check.status === status).length)
    }
    assert.ok(report.issues.some((issue) => issue.type === 'Broken links' && issue.severity === 'High' && issue.evidence.endsWith('/missing')))
    assert.ok(report.issues.some((issue) => issue.type === 'Image alt text' && issue.severity === 'Medium'))
    assert.ok(report.issues.some((issue) => issue.type === 'Browser console' && issue.description.includes('Fixture console error')))
    assert.match(report.screenshot, /^data:image\/jpeg;base64,/)
  } finally {
    await close(api)
    await close(fixture)
  }
})

test('clean pages produce a passing report without issues', { timeout: 60000 }, async () => {
  const fixture = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html')
    res.end('<!doctype html><html lang="en"><title>Clean page</title><h1>Clean page</h1></html>')
  })
  const target = await listen(fixture)
  try {
    const report = await runCheck(target)
    assert.deepEqual(report.issues, [])
    assert.deepEqual(report.summary, { Passed: 6, Failed: 0, Warning: 0 })
    assert.equal(report.accessibility.score, 100)
    assert.equal(report.accessibility.totalIssues, 0)
    assert.equal(report.performance.available, true)
    assert.equal(report.performance.responseStatus, 200)
    assert.ok(report.performance.domContentLoadedMs !== null)
    assert.ok(report.performance.loadMs !== null)
    assert.ok(report.checks.every((check) => check.status === 'Passed'))
  } finally {
    await close(fixture)
  }
})

test('performance analysis measures slow resources and failed responses', { timeout: 60000 }, async () => {
  const fixture = http.createServer((req, res) => {
    if (req.url === '/slow.svg') {
      const timer = setTimeout(() => {
        res.setHeader('Content-Type', 'image/svg+xml')
        res.end('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')
      }, 1200)
      res.on('close', () => clearTimeout(timer))
      return
    }
    if (req.url === '/missing') { res.writeHead(404); return res.end('Missing') }
    res.setHeader('Content-Type', 'text/html')
    res.end('<!doctype html><html lang="en"><title>Timing fixture</title><img alt="Slow" src="/slow.svg"><img alt="Missing" src="/missing"></html>')
  })
  const target = await listen(fixture)
  try {
    const report = await runCheck(target)
    const perf = report.performance
    assert.equal(perf.available, true)
    assert.equal(perf.responseStatus, 200)
    assert.ok(perf.loadMs >= perf.domContentLoadedMs)
    assert.ok(perf.resourceCount >= 2)
    assert.ok(perf.slowResources.some((resource) => resource.url.endsWith('/slow.svg') && resource.durationMs >= 1000))
    assert.ok(perf.failedRequests.some((request) => request.url.endsWith('/missing') && request.error === 'HTTP 404'))
    assert.ok(perf.recommendations.length > 0)
    assert.ok(report.accessibility)
  } finally {
    await close(fixture)
  }
})

test('quality scores change with real website findings', { timeout: 60000 }, async () => {
  const fixture = http.createServer((req, res) => {
    if (req.url === '/missing') { res.writeHead(404); return res.end('Missing') }
    res.setHeader('Content-Type', 'text/html')
    if (req.url === '/clean') return res.end('<!doctype html><html lang="en"><title>Clean page</title><h1>Clean page</h1></html>')
    res.end('<!doctype html><html><title>Home</title><button></button><a href="/missing">Missing</a><script>console.error("Demo error")</script></html>')
  })
  const base = await listen(fixture)
  try {
    const clean = (await runCheck(`${base}/clean`)).qualityScore
    const issues = (await runCheck(`${base}/issues`)).qualityScore
    assert.equal(clean.categories.Functionality.score, 100)
    assert.equal(clean.categories.Accessibility.score, 100)
    assert.ok(issues.categories.Functionality.score < clean.categories.Functionality.score)
    assert.ok(issues.categories.Accessibility.score < clean.categories.Accessibility.score)
    assert.ok(issues.score < clean.score)
    assert.ok(issues.priorityIssues.some((issue) => issue.severity === 'High'))
  } finally {
    await close(fixture)
  }
})

test('accessibility audit reports real unnamed controls and document issues', { timeout: 60000 }, async () => {
  const fixture = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html')
    res.end(`<!doctype html><html><head><title>Home</title></head><body>
      <img alt="" src="data:," /><img src="data:," />
      <label for="named">Name</label><input id="named"><input id="unnamed">
      <input type="password"><input type="password" aria-label="Password">
      <button>Save</button><button></button><a href="#target"></a>
      <div id="target"></div><div id="duplicate"></div><div id="duplicate"></div>
      </body></html>`)
  })
  const target = await listen(fixture)
  try {
    const report = await runCheck(target)
    const audit = report.accessibility
    assert.equal(audit.evaluatedRules, 7)
    assert.equal(audit.score, 0)
    const counts = Object.fromEntries(audit.rules.map((rule) => [rule.name, rule.count]))
    assert.deepEqual(counts, { 'Image alt text': 1, 'Form labels': 2, 'Unnamed buttons': 1,
      'Unnamed links': 1, 'Document title': 1, 'Document language': 1, 'Duplicate IDs': 1 })
    assert.equal(audit.totalIssues, 8)
    assert.equal(audit.findings.length, 8)
    assert.ok(audit.findings.every((finding) => finding.fix && finding.category === 'Accessibility'))
  } finally {
    await close(fixture)
  }
})

test('navigation timeout returns a failed report', { timeout: 60000 }, async () => {
  const fixture = http.createServer((req, res) => {
    const timer = setTimeout(() => { res.end('Delayed page') }, 1000)
    res.on('close', () => clearTimeout(timer))
  })
  const target = await listen(fixture)
  try {
    const report = await runCheck(target, { pageTimeout: 100 })
    assert.equal(report.checks[0].status, 'Failed')
    assert.match(report.checks[0].description, /timed out/)
    assert.deepEqual(report.summary, { Passed: 0, Failed: 1, Warning: 0 })
    assert.equal(report.screenshot, null)
    assert.equal(report.performance.available, false)
    assert.match(report.performance.reason, /timed out/)
    assert.equal(report.qualityScore.score, null)
    assert.equal(report.qualityScore.rating, 'Incomplete')
  } finally {
    await close(fixture)
  }
})
