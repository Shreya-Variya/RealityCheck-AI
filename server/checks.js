const { chromium } = require('playwright')
const { auditAccessibility } = require('./accessibility')
const { collectPerformance } = require('./performance')
const { scoreQuality } = require('./quality-score')
const { generateRecommendations } = require('./recommendations')

const PAGE_TIMEOUT = 15000
const LINK_TIMEOUT = 5000
const MAX_LINKS = 20
const MAX_EVIDENCE = 50

async function evaluateWithTimeout(page, callback) {
  let timer
  try {
    return await Promise.race([
      page.evaluate(callback),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Check timed out')), 5000) }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

async function checkLink(link, origin, request) {
  let current = link
  for (let redirects = 0; redirects <= 5; redirects++) {
    const response = await request.get(current, { timeout: LINK_TIMEOUT, maxRedirects: 0, failOnStatusCode: false })
    try {
      const status = response.status()
      if (status >= 400) return { kind: 'broken', detail: `HTTP ${status}` }
      if (status >= 300 && status < 400) {
        const location = response.headers().location
        if (!location) return { kind: 'unknown', detail: 'Redirect without a destination' }
        const next = new URL(location, current)
        if (next.origin !== origin) return { kind: 'unknown', detail: 'Redirects outside this site' }
        current = next.href
      } else {
        return { kind: 'ok' }
      }
    } finally {
      await response.dispose()
    }
  }
  return { kind: 'unknown', detail: 'Too many redirects' }
}

async function runCheck(url, { pageTimeout = PAGE_TIMEOUT } = {}) {
  const browser = await chromium.launch({ headless: true })
  const report = { url, checkedAt: new Date().toISOString(), checks: [], issues: [], screenshot: null, accessibility: null, performance: null }
  const addIssue = (type, severity, description, fix, evidence) => {
    report.issues.push({ type, severity, description, fix, ...(evidence && { evidence }) })
  }
  const addCheck = (name, status, description, extra = {}) => {
    report.checks.push({ name, status, description, ...extra })
  }
  const incomplete = (name) => {
    const description = `${name} could not be completed.`
    const fix = 'Retry the check when the page is available.'
    addCheck(name, 'Warning', description, { fix, complete: false })
    addIssue(name, 'Low', description, fix)
  }

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await context.addInitScript(() => performance.setResourceTimingBufferSize(2000))
    const page = await context.newPage()
    const failures = { count: 0, items: [] }
    const recordFailure = (url, error) => {
      failures.count++
      if (failures.items.length < MAX_EVIDENCE) failures.items.push({ url, error })
    }
    page.on('requestfailed', (request) => {
      recordFailure(request.url(), request.failure()?.errorText || 'Request failed')
    })
    page.on('response', (response) => { if (response.status() >= 400) recordFailure(response.url(), `HTTP ${response.status()}`) })
    const consoleErrors = []
    const recordError = (message) => {
      const text = message.slice(0, 500)
      if (consoleErrors.length < MAX_EVIDENCE && !consoleErrors.includes(text)) consoleErrors.push(text)
    }
    page.on('console', (message) => { if (message.type() === 'error') recordError(message.text()) })
    page.on('pageerror', (error) => recordError(error.message))

    let response
    const navigationStart = process.hrtime.bigint()
    try {
      response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: pageTimeout })
    } catch (error) {
      const description = error.name === 'TimeoutError' ? 'Page loading timed out.' : 'The browser could not load the page.'
      report.performance = { available: false, reason: description }
      const fix = 'Check the URL and website availability, then retry.'
      addCheck('Page loading', 'Failed', description, { fix })
      addIssue('Page loading', 'High', description, fix)
      return finishReport(report)
    }
    const status = response?.status()
    const navigationToDomMs = Math.round(Number(process.hrtime.bigint() - navigationStart) / 1e6)
    report.performance = await collectPerformance(page, status ?? null, navigationToDomMs, failures)
    if (status === undefined || status >= 400) {
      const description = status ? `The page returned HTTP ${status}.` : 'No HTTP response was received.'
      const fix = 'Check the page URL and server response.'
      addCheck('Page loading', 'Failed', description, { fix })
      addIssue('Page loading', 'High', description, fix)
      return finishReport(report)
    }
    addCheck('Page loading', 'Passed', `The page returned HTTP ${status}.`)

    // Capture evidence independently so a failed screenshot cannot stop other checks.
    try {
      const screenshot = await page.screenshot({ type: 'jpeg', quality: 75, timeout: 5000, animations: 'disabled' })
      report.screenshot = `data:image/jpeg;base64,${screenshot.toString('base64')}`
      addCheck('Screenshot', 'Passed', 'A screenshot was captured.')
    } catch {
      incomplete('Screenshot')
    }
    const loadingErrors = [...consoleErrors]

    try {
      const audit = await auditAccessibility(page)
      report.accessibility = audit
      report.issues.push(...audit.findings)
      const alt = audit.rules.find((rule) => rule.name === 'Image alt text')
      if (alt.status === 'Incomplete') {
        incomplete('Image alt text')
      } else if (alt.count) {
        addCheck('Image alt text', 'Warning', `${alt.count} image(s) lack alt attributes.`,
          { fix: 'Add descriptive alt text to informative images. Use alt="" for decorative images.' })
      } else {
        addCheck('Image alt text', 'Passed', 'All images have alt attributes.')
      }
      const otherRules = audit.rules.filter((rule) => rule.name !== 'Image alt text')
      const incompleteRules = otherRules.filter((rule) => rule.status === 'Incomplete').length
      const otherIssues = otherRules.reduce((sum, rule) => sum + (rule.count || 0), 0)
      addCheck('Accessibility audit', incompleteRules || otherIssues ? 'Warning' : 'Passed',
        `${otherIssues} additional accessibility finding(s); ${incompleteRules} rule(s) could not be evaluated.`)
    } catch {
      incomplete('Image alt text')
      incomplete('Accessibility audit')
    }

    try {
      const links = await evaluateWithTimeout(page, () => {
        const origin = location.origin
        return [...new Set([...document.querySelectorAll('a[href]')].flatMap((anchor) => {
          try {
            const link = new URL(anchor.href)
            if (!['http:', 'https:'].includes(link.protocol) || link.origin !== origin) return []
            link.hash = ''
            return [link.href]
          } catch { return [] }
        }))]
      })
      const selected = links.slice(0, MAX_LINKS)
      const origin = new URL(page.url()).origin
      const results = []
      for (let i = 0; i < selected.length; i += 4) {
        const batch = await Promise.all(selected.slice(i, i + 4).map(async (link) => {
          try { return { link, ...await checkLink(link, origin, context.request) } }
          catch { return { link, kind: 'unknown', detail: 'Request failed or timed out' } }
        }))
        results.push(...batch)
      }
      const broken = results.filter((result) => result.kind === 'broken')
      const unknown = results.filter((result) => result.kind === 'unknown')
      const fix = 'Update broken links to working pages and retry links that could not be checked.'
      const evidence = [...broken, ...unknown].map((result) => `${result.link} — ${result.detail}`)
      addCheck('Broken links', broken.length ? 'Failed' : unknown.length || links.length > MAX_LINKS ? 'Warning' : 'Passed',
        `Checked ${selected.length} of ${links.length} internal links. ${broken.length} broken, ${unknown.length} could not be verified.`,
        { ...(unknown.length ? { complete: false } : {}), ...(broken.length || unknown.length ? { fix, evidence } : {}) })
      broken.forEach((result) => addIssue('Broken links', 'High', `Internal link returned ${result.detail}.`, fix, result.link))
      unknown.forEach((result) => addIssue('Broken links', 'Low', result.detail, fix, result.link))
      if (links.length > MAX_LINKS) addIssue('Broken links', 'Low', `Only the first ${MAX_LINKS} internal links were checked.`, 'Review the remaining links separately.')
    } catch {
      incomplete('Broken links')
    }

    if (loadingErrors.length) {
      const fix = 'Review the console message and correct the underlying JavaScript or resource error.'
      addCheck('Browser console', 'Failed', `${loadingErrors.length} unique browser error(s) captured.`, { fix, evidence: loadingErrors })
      loadingErrors.forEach((message) => addIssue('Browser console', 'Medium', message, fix))
    } else {
      addCheck('Browser console', 'Passed', 'No browser errors were captured during page loading.')
    }
    return finishReport(report)
  } finally {
    await browser.close()
  }
}

async function finishReport(report) {
  report.summary = Object.fromEntries(['Passed', 'Failed', 'Warning'].map((status) => [status, report.checks.filter((check) => check.status === status).length]))
  report.qualityScore = scoreQuality(report)
  report.recommendations = await generateRecommendations(report)
  return report
}

module.exports = { runCheck }
