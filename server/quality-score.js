const WEIGHTS = { Functionality: 0.40, Accessibility: 0.35, Performance: 0.25 }
const PENALTY = { High: 25, Medium: 10, Low: 3 }
const METHODOLOGY = [
  'Functionality starts at 100. Failed page, link, and console checks deduct 25, 25, and 10 points respectively. Warnings deduct half the corresponding amount, rounded up.',
  'Accessibility starts at 100 and deducts 25 per High, 10 per Medium, and 3 per Low finding. Duplicate ID groups count once each.',
  'Performance starts at 100. Full load over 2, 4, or 8 seconds deducts 10, 25, or 50 points respectively. Each slow resource deducts 5 points (maximum 25), and each failed request deducts 10 (maximum 30).',
  'Category scores are floored at zero. The overall score weights Functionality 40%, Accessibility 35%, and Performance 25%, rounded to the nearest integer. All categories must be complete.',
  'Ratings are Excellent at 90–100, Good at 75–89, Needs Improvement at 50–74, and Poor below 50. These are preliminary heuristics, not certification.',
]

const clamp = (value) => Math.max(0, Math.min(100, value))
const incomplete = (reason) => ({ status: 'Incomplete', score: null, reasons: [reason] })
const complete = (score, reasons) => ({ status: 'Complete', score: clamp(score), reasons })

function scoreQuality(report) {
  const required = { 'Page loading': 'High', 'Broken links': 'High', 'Browser console': 'Medium' }
  const checks = Array.isArray(report.checks) ? report.checks : []
  const missing = Object.keys(required).filter((name) => {
    const check = checks.find((item) => item.name === name)
    return !check || check.complete === false || !['Passed', 'Failed', 'Warning'].includes(check.status)
  })
  let functionality
  if (missing.length) {
    functionality = incomplete(`Required checks unavailable or incomplete: ${missing.join(', ')}.`)
  } else {
    let deductions = 0
    const reasons = []
    for (const [name, severity] of Object.entries(required)) {
      const check = checks.find((item) => item.name === name)
      const penalty = check.status === 'Failed' ? PENALTY[severity] : check.status === 'Warning' ? Math.ceil(PENALTY[severity] / 2) : 0
      if (penalty) { deductions += penalty; reasons.push(`${name}: ${check.status} (−${penalty}).`) }
    }
    functionality = complete(100 - deductions, reasons.length ? reasons : ['All required functionality checks passed.'])
  }

  const audit = report.accessibility
  let accessibility
  if (!audit || !Array.isArray(audit.rules) || !audit.rules.length) {
    accessibility = incomplete('Accessibility audit was unavailable.')
  } else if (audit.rules.some((rule) => rule.status === 'Incomplete' || !Number.isFinite(rule.count))) {
    accessibility = incomplete(`Accessibility rules incomplete: ${audit.rules.filter((rule) => rule.status === 'Incomplete' || !Number.isFinite(rule.count)).map((rule) => rule.name).join(', ')}.`)
  } else {
    let deductions = 0
    const reasons = []
    for (const rule of audit.rules) {
      const penalty = (PENALTY[rule.severity] || 10) * rule.count
      if (penalty) { deductions += penalty; reasons.push(`${rule.name}: ${rule.count} finding(s) (−${penalty}).`) }
    }
    accessibility = complete(100 - deductions, reasons.length ? reasons : ['No findings in the evaluated accessibility rules.'])
  }

  const perf = report.performance
  let performance
  if (!perf?.available || !perf.loadCompleted || !Number.isFinite(perf.loadMs) || !Number.isFinite(perf.slowResourceCount) || !Number.isFinite(perf.failedRequestCount)) {
    performance = incomplete(perf?.reason || 'Full-load timing or resource measurements were unavailable.')
  } else {
    const loadPenalty = perf.loadMs > 8000 ? 50 : perf.loadMs > 4000 ? 25 : perf.loadMs > 2000 ? 10 : 0
    const slowPenalty = Math.min(25, perf.slowResourceCount * 5)
    const failurePenalty = Math.min(30, perf.failedRequestCount * 10)
    const reasons = []
    if (loadPenalty) reasons.push(`Full load took ${perf.loadMs} ms (−${loadPenalty}).`)
    if (slowPenalty) reasons.push(`${perf.slowResourceCount} slow resource(s) (−${slowPenalty}).`)
    if (failurePenalty) reasons.push(`${perf.failedRequestCount} failed request(s) (−${failurePenalty}).`)
    performance = complete(100 - loadPenalty - slowPenalty - failurePenalty, reasons.length ? reasons : ['No performance penalties triggered.'])
  }

  const categories = { Functionality: functionality, Accessibility: accessibility, Performance: performance }
  const ready = Object.values(categories).every((category) => category.status === 'Complete')
  const score = ready ? Math.round(Object.entries(categories).reduce((sum, [name, category]) => sum + category.score * WEIGHTS[name], 0)) : null
  const rating = score === null ? 'Incomplete' : score >= 90 ? 'Excellent' : score >= 75 ? 'Good' : score >= 50 ? 'Needs Improvement' : 'Poor'
  const priorityIssues = (Array.isArray(report.issues) ? report.issues : []).map(({ type, severity, description, fix }) => ({ type, severity, description, fix }))
  if (performance.status === 'Complete' && perf) {
    if (perf.loadMs > 2000) priorityIssues.push({ type: 'Full-load timing', severity: perf.loadMs > 8000 ? 'High' : perf.loadMs > 4000 ? 'Medium' : 'Low', description: `Full load measured ${perf.loadMs} ms.`, fix: 'Review the timing and resource evidence before choosing optimizations.' })
    if (perf.slowResourceCount) priorityIssues.push({ type: 'Slow resources', severity: 'Medium', description: `${perf.slowResourceCount} resource(s) exceeded the timing threshold.`, fix: 'Review the measured resource URLs and durations.' })
    if (perf.failedRequestCount) priorityIssues.push({ type: 'Failed requests', severity: 'Medium', description: `${perf.failedRequestCount} failed request(s) were observed.`, fix: 'Review the recorded request errors.' })
  }
  priorityIssues.sort((a, b) => (PENALTY[b.severity] || 0) - (PENALTY[a.severity] || 0))
  return { score, rating, categories, weights: WEIGHTS, methodology: METHODOLOGY, priorityIssues: priorityIssues.slice(0, 10) }
}

module.exports = { scoreQuality }
