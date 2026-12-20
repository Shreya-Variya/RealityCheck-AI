const { spawn } = require('node:child_process')
const http = require('node:http')
const path = require('node:path')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { app } = require('../index')

async function main() {
  const demoMode = process.argv[2] === '--demo'
  const publicTarget = demoMode ? 'https://example.com' : process.argv[2]
  const api = http.createServer(app)
  const fixture = http.createServer((req, res) => {
    if (req.url === '/missing') { res.writeHead(404); return res.end('Missing') }
    res.setHeader('Content-Type', 'text/html')
    if (req.url === '/clean') return res.end('<!doctype html><html lang="en"><title>Clean page</title><h1>Clean page</h1></html>')
    res.end('<title>Test page</title><a href="/missing">Missing</a><img src="/image"><script>console.error("Test error")</script>')
  })
  let vite
  let browser
  try {
    await new Promise((resolve, reject) => api.listen(5000, '127.0.0.1', resolve).once('error', reject))
    await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
    const client = path.resolve(__dirname, '../../client')
    // Vite's project lock can retain a PID later reused by another Windows process.
    // The strict port check still prevents this test from sharing a running server.
    vite = spawn(process.execPath, [path.join(client, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5173', '--strictPort', '--bypass-lock'], { cwd: client, stdio: 'inherit' })
    const ready = await Promise.race([
      new Promise((resolve) => {
        const timer = setInterval(async () => {
          try { if ((await fetch('http://localhost:5173')).ok) { clearInterval(timer); resolve(true) } } catch { /* starting */ }
        }, 200)
        vite.once('exit', () => { clearInterval(timer); resolve(false) })
      }),
      new Promise((resolve) => setTimeout(() => resolve(false), 15000).unref()),
    ])
    if (!ready) throw new Error('Vite did not start on port 5173.')
    browser = await chromium.launch()
    const page = await browser.newPage({ acceptDownloads: true })
    await page.goto('http://localhost:5173')
    if (demoMode) {
      const progress = page.getByRole('progressbar', { name: 'Website checks in progress' }).waitFor()
      await page.getByRole('button', { name: 'Try Demo' }).click()
      await progress
      assert.equal(await page.getByLabel('Website URL').inputValue(), publicTarget)
    } else {
      await page.getByLabel('Website URL').fill(publicTarget || `http://127.0.0.1:${fixture.address().port}`)
      await page.getByRole('button', { name: 'Run Tests' }).click()
    }
    await page.getByRole('heading', { name: 'Page loading' }).waitFor({ timeout: 60000 })
    assert.equal(await page.getByRole('heading', { name: 'Broken links' }).count(), 1)
    assert.equal(await page.getByRole('heading', { name: 'Image alt text' }).count(), 1)
    assert.equal(await page.getByRole('heading', { name: 'Browser console' }).count(), 1)
    assert.equal(await page.getByAltText('Screenshot of the tested page').count(), 1)
    if (!publicTarget) {
      assert.ok(await page.getByRole('region', { name: 'Individual issues' }).getByText('High', { exact: true }).count())
      assert.ok(await page.getByRole('region', { name: 'Individual issues' }).getByText('Medium', { exact: true }).count())
    }
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download JSON' }).click()
    const download = await downloadPromise
    assert.equal(download.suggestedFilename(), 'realitycheck-report.json')
    const report = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'))
    assert.ok(report.checks.some((check) => check.name === 'Page loading' && check.status === 'Passed'))
    assert.ok(await page.getByRole('region', { name: 'Accessibility audit' }).count())
    assert.equal(report.accessibility.evaluatedRules, 7)
    assert.ok(await page.getByRole('region', { name: 'Performance analysis' }).count())
    assert.equal(report.performance.available, true)
    assert.equal(report.performance.responseStatus, 200)
    assert.ok(await page.getByRole('region', { name: 'Overall quality score' }).count())
    assert.ok(report.qualityScore.categories.Functionality)
    assert.ok(await page.getByRole('region', { name: 'Recommended Actions' }).count())
    assert.ok(report.recommendations)
    if (!publicTarget) {
      const action = page.getByRole('region', { name: 'Recommended Actions' }).locator('details').first()
      await action.locator('summary').click()
      assert.ok(await action.getByText('Why it matters').count())
      assert.ok(report.recommendations.items.some((item) => item.type === 'Broken links' && item.source === 'Rules'))
    }
    for (const status of ['Passed', 'Failed', 'Warning']) {
      const expected = report.checks.filter((check) => check.status === status).length
      assert.equal(report.summary[status], expected)
      const count = page.locator(`.count.${status.toLowerCase()}`)
      assert.equal(await count.locator('strong').textContent(), String(expected))
    }
    if (!publicTarget) {
      assert.ok(report.issues.some((issue) => issue.type === 'Broken links' && issue.severity === 'High'))
      assert.equal(report.summary.Failed, 2)
    }
    const pdfDownloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download PDF Report' }).click()
    const pdfDownload = await pdfDownloadPromise
    assert.equal(pdfDownload.suggestedFilename(), 'realitycheck-report.pdf')
    const pdf = require('node:fs').readFileSync(await pdfDownload.path())
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
    assert.ok(pdf.length > 1000)
    if (process.env.PDF_SMOKE_OUTPUT) await pdfDownload.saveAs(process.env.PDF_SMOKE_OUTPUT)
    await page.getByRole('button', { name: 'Run again' }).click()
    await page.getByRole('button', { name: 'Run again' }).waitFor({ timeout: 60000 })
    assert.equal(await page.getByRole('button', { name: 'View report' }).count(), 2)
    await page.reload()
    await page.getByRole('button', { name: 'View report' }).first().waitFor()
    await page.getByRole('button', { name: 'View report' }).first().click()
    await page.getByAltText('Screenshot of the tested page').waitFor({ timeout: 10000 })
    assert.equal(await page.getByAltText('Screenshot of the tested page').count(), 1)
    await page.getByRole('button', { name: 'Run Another Test' }).click()
    assert.equal(await page.getByLabel('Website URL').inputValue(), '')
    assert.equal(await page.getByLabel('Website URL').evaluate((element) => element === document.activeElement), true)
    assert.equal(await page.getByRole('button', { name: 'View report' }).count(), 2)
    if (demoMode) {
      await page.getByLabel('Website URL').fill(`http://127.0.0.1:${fixture.address().port}`)
      await page.getByRole('button', { name: 'Run Tests' }).click()
      await page.getByRole('heading', { name: 'Page loading' }).waitFor({ timeout: 60000 })
      assert.ok(await page.getByRole('region', { name: 'Individual issues' }).getByText('High', { exact: true }).count())
    }
    const previousUrl = await page.locator('.history li strong').first().textContent()
    await page.getByLabel('Website URL').fill(`http://127.0.0.1:${fixture.address().port}/clean`)
    await page.getByRole('button', { name: 'Run Tests' }).click()
    await page.getByText('No issues detected in the completed checks.').waitFor({ timeout: 60000 })
    await page.getByRole('button', { name: 'View report' }).nth(1).click()
    await page.waitForFunction(() => document.activeElement?.id === 'results-heading')
    assert.equal(await page.locator('.results-panel .panel-heading p').textContent(), previousUrl)
    await page.waitForFunction(() => {
      const heading = document.getElementById('results-heading').getBoundingClientRect()
      return heading.top >= 0 && heading.top < window.innerHeight
    })
    console.log('Dashboard workflow, JSON and PDF downloads, rerun and session history passed.')
  } finally {
    if (browser) await browser.close()
    if (vite) vite.kill()
    api.close()
    fixture.close()
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
