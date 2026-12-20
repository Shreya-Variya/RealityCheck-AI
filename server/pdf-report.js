const { chromium } = require('playwright')

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character])

function recommendationHtml(item) {
  if (!item) return ''
  return `<p><b>Recommendation (${escapeHtml(item.source)})</b></p><p><b>Why it matters</b> ${escapeHtml(item.why)}</p>
    <p><b>Suggested action</b> ${escapeHtml(item.fix)}</p>${item.example ? `<p><b>Example</b> ${escapeHtml(item.example)}</p>` : ''}`
}

function recommendedActionsHtml(recommendations) {
  if (!recommendations) return '<p>Recommendations unavailable for this report.</p>'
  const items = Array.isArray(recommendations.items) ? recommendations.items : []
  return `<p>${escapeHtml(recommendations.note)} Prioritized by severity, then estimated user impact.</p>
    ${items.length ? items.slice(0, 10).map((item) => `<article><strong>${escapeHtml(item.severity)} · ${escapeHtml(item.type)}</strong><p>${escapeHtml(item.description)}</p>${recommendationHtml(item)}</article>`).join('') : '<p>No detected issues triggered recommendations.</p>'}`
}

function qualityHtml(quality) {
  if (!quality) return '<p>Quality score unavailable for this report.</p>'
  const categories = Object.entries(quality.categories || {})
  return `<p><b>Overall</b> ${quality.score === null ? 'Incomplete' : `${escapeHtml(quality.score)}/100`} · ${escapeHtml(quality.rating)}</p>
    ${categories.map(([name, category]) => `<h3>${escapeHtml(name)}</h3><p>${category.score === null ? 'Incomplete' : `${escapeHtml(category.score)}/100`} · Weight ${escapeHtml(Math.round((quality.weights?.[name] || 0) * 100))}%</p>${(category.reasons || []).map((reason) => `<p>${escapeHtml(reason)}</p>`).join('')}`).join('')}
    <h3>Scoring method</h3>${(quality.methodology || []).map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
    <h3>Highest-priority issues</h3>${quality.priorityIssues?.length ? quality.priorityIssues.map((issue) => `<p><b>${escapeHtml(issue.severity)} · ${escapeHtml(issue.type)}</b> ${escapeHtml(issue.description)} Suggested fix: ${escapeHtml(issue.fix)}</p>`).join('') : '<p>No prioritized issues were recorded.</p>'}`
}

function performanceHtml(performance) {
  if (!performance?.available) return `<p>${escapeHtml(performance?.reason || 'Performance metrics unavailable for this report.')}</p>`
  const ms = (value) => value == null ? 'Unavailable' : `${escapeHtml(value)} ms`
  const size = performance.transferBytes == null ? 'Unavailable' : `${escapeHtml((performance.transferBytes / 1024).toFixed(1))} KiB`
  const metrics = [
    ['HTTP status', performance.responseStatus ?? 'Unavailable'], ['Navigation to DOM', ms(performance.navigationToDomMs)],
    ['DOM Content Loaded', ms(performance.domContentLoadedMs)], ['Full load', ms(performance.loadMs)],
    ['Resources observed', performance.resourceCount], ['Visible transfer size', size],
  ]
  const slow = Array.isArray(performance.slowResources) ? performance.slowResources : []
  const failed = Array.isArray(performance.failedRequests) ? performance.failedRequests : []
  const recommendations = Array.isArray(performance.recommendations) ? performance.recommendations : []
  return `${metrics.map(([label, value]) => `<p><b>${label}</b> ${escapeHtml(value)}</p>`).join('')}
    <p>Transfer sizes visible for ${escapeHtml(performance.resourcesWithVisibleSize)} of ${escapeHtml(performance.resourceCount)} observed resources.</p>
    <h3>Slow resources (${escapeHtml(performance.slowResourceCount)})</h3><p>Threshold ${escapeHtml(performance.slowThresholdMs)} ms. Up to 20 shown.</p>
    ${slow.map((resource) => `<p>${escapeHtml(resource.url)} · ${ms(resource.durationMs)}</p>`).join('')}
    <h3>Failed requests (${escapeHtml(performance.failedRequestCount)})</h3>${failed.map((request) => `<p>${escapeHtml(request.url)} · ${escapeHtml(request.error)}</p>`).join('')}
    <h3>Recommendations</h3>${recommendations.length ? recommendations.map((item) => `<p>${escapeHtml(item)}</p>`).join('') : '<p>No recommendations triggered by available measurements.</p>'}`
}

function reportHtml(report) {
  const checks = report.checks.filter((check) => check && typeof check === 'object')
  const issues = Array.isArray(report.issues) ? report.issues.filter((issue) => issue && typeof issue === 'object') : []
  const statuses = ['Passed', 'Failed', 'Warning']
  const severities = ['High', 'Medium', 'Low']
  const date = new Date(report.checkedAt)
  const dateText = Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC')
  const screenshot = typeof report.screenshot === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(report.screenshot) ? report.screenshot : null
  const other = issues.filter((issue) => !severities.includes(issue.severity))
  const issueCard = (issue) => {
    const index = report.issues.indexOf(issue)
    const recommendation = report.recommendations?.items?.find((item) => item.issueIndex === index)
    return `<article><strong>${escapeHtml(issue.type || 'Issue')}</strong><p>${escapeHtml(issue.description)}</p>${issue.evidence ? `<p class="evidence"><b>Evidence</b> ${escapeHtml(issue.evidence)}</p>` : ''}<p><b>Suggested fix</b> ${escapeHtml(issue.fix || 'No suggestion available.')}</p>${recommendationHtml(recommendation)}</article>`
  }
  const groups = [...severities.map((severity) => ({ severity, items: issues.filter((issue) => issue.severity === severity) })), ...(other.length ? [{ severity: 'Unclassified', items: other }] : [])]
  return `<!doctype html><html><head><meta charset="utf-8"><title>RealityCheck AI Website Quality Report</title><style>
    * { box-sizing: border-box; } body { font: 11pt/1.5 Arial, sans-serif; color: #18243a; margin: 0; }
    h1 { font-size: 25pt; line-height: 1.15; margin: 8px 0 12px; color: #172b57; }
    h2 { font-size: 17pt; color: #2349ad; margin: 22px 0 9px; break-after: avoid; }
    h3 { font-size: 13pt; margin: 14px 0 6px; break-after: avoid; }
    p { margin: 5px 0; overflow-wrap: anywhere; } .eyebrow { color: #315cdd; font-weight: bold; font-size: 9pt; letter-spacing: 2px; }
    .meta { color: #50627e; } .summary { display: flex; gap: 10px; margin: 10px 0; }
    .stat { flex: 1; padding: 12px; border: 1px solid #dce4f1; border-radius: 8px; background: #f4f7fc; }
    .stat b { display: block; font-size: 19pt; } .passed { color: #176840; } .failed { color: #a52532; } .warning { color: #825400; }
    article { padding: 10px 12px; border: 1px solid #dce4f1; border-radius: 7px; margin: 7px 0; break-inside: avoid; }
    .evidence { color: #50627e; font-size: 10pt; } figure { margin: 8px 0; break-inside: avoid; }
    img { display: block; max-width: 100%; max-height: 165mm; border: 1px solid #dce4f1; }
    figcaption { font-size: 9pt; color: #50627e; margin-top: 5px; }
  </style></head><body><div class="eyebrow">REALITYCHECK AI</div><h1>RealityCheck AI Website Quality Report</h1>
  <div class="meta"><p><b>Website</b> ${escapeHtml(report.url)}</p><p><b>Test date</b> ${escapeHtml(dateText)}</p></div>
  <h2>Overall quality score</h2>${qualityHtml(report.qualityScore)}
  <h2>Recommended Actions</h2>${recommendedActionsHtml(report.recommendations)}
  <h2>Check summary</h2><div class="summary">${statuses.map((status) => `<div class="stat ${status.toLowerCase()}"><b>${checks.filter((check) => check.status === status).length}</b>${status}</div>`).join('')}</div>
  ${checks.length ? checks.map((check) => `<p><b>${escapeHtml(check.name)}</b> · ${escapeHtml(check.status)} — ${escapeHtml(check.description)}</p>`).join('') : '<p>No checks were included in this report.</p>'}
  <h2>Accessibility audit</h2>${report.accessibility ? `<p><b>Preliminary score</b> ${report.accessibility.score === null ? 'Unavailable' : `${escapeHtml(report.accessibility.score)}/100`} · ${escapeHtml(report.accessibility.totalIssues)} findings</p>
    <p>Based on rules passed out of rules evaluated (${escapeHtml(report.accessibility.evaluatedRules)} of ${escapeHtml(report.accessibility.totalRules)} evaluated). This is not official WCAG certification. Findings appear under issues by severity.</p>
    ${(Array.isArray(report.accessibility.rules) ? report.accessibility.rules : []).map((rule) => `<p>${escapeHtml(rule.name)} · ${escapeHtml(rule.status)}</p>`).join('')}` : '<p>Accessibility audit unavailable for this report.</p>'}
  <h2>Performance analysis</h2>${performanceHtml(report.performance)}
  <h2>Issues by severity</h2>${issues.length ? groups.map(({ severity, items }) => `<h3>${severity} (${items.length})</h3>${items.length ? items.map(issueCard).join('') : '<p>No issues in this group.</p>'}`).join('') : '<p>No issues were recorded.</p>'}
  <h2>Screenshot evidence</h2>${screenshot ? `<figure><img src="${screenshot}" alt="Tested page screenshot"><figcaption>Page viewport captured during the test.</figcaption></figure>` : '<p>No screenshot was available for this run.</p>'}
  </body></html>`
}

async function renderPdf(report) {
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage()
    await page.setContent(reportHtml(report), { waitUntil: 'load', timeout: 15000 })
    return await page.pdf({ format: 'A4', printBackground: true, displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="font:9px Arial;color:#50627e;width:100%;text-align:center">RealityCheck AI · Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
      margin: { top: '18mm', bottom: '20mm', left: '17mm', right: '17mm' },
    })
  } finally {
    await browser.close()
  }
}

module.exports = { renderPdf, reportHtml }
