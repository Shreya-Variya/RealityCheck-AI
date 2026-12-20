import { useRef, useState } from 'react'
import './App.css'

const apiUrl = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '')).replace(/\/+$/, '')
const HISTORY_KEY = 'realitycheck-session-history'
const HISTORY_LIMIT = 5
const DEMO_URL = 'https://example.com'

function readHistory() {
  try {
    const entries = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]')
    return Array.isArray(entries) ? entries.filter((entry) => entry?.id && typeof entry.report?.url === 'string' && Array.isArray(entry.report.checks)).slice(0, HISTORY_LIMIT) : []
  } catch {
    return []
  }
}

function saveHistory(entries) {
  // Screenshots can exceed browser storage limits. Keep the newest entries that fit.
  for (let count = entries.length; count > 0; count--) {
    try {
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, count)))
      return
    } catch { /* Try fewer entries. */ }
  }
  try { sessionStorage.removeItem(HISTORY_KEY) } catch { /* Storage may be unavailable. */ }
}

function Mark() {
  return <svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="17" cy="17" r="10" stroke="currentColor" strokeWidth="3"/><path d="m24 24 9 9M10 17h5l3-5 3 10 3-5h4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
}

function IssueCard({ issue }) {
  return <article className="issue"><div className="check-title"><strong>{issue.type}</strong><span className={`badge severity-${issue.severity.toLowerCase()}`} aria-label={`${issue.severity} severity`}>{issue.severity}</span></div><p>{issue.description}</p>{issue.evidence && <p className="evidence"><b>Evidence</b> {issue.evidence}</p>}<p className="fix"><b>Suggested fix</b> {issue.fix}</p></article>
}

function RecommendationDetails({ recommendation }) {
  if (!recommendation) return null
  return <details className="recommendation-detail"><summary>Recommendation · {recommendation.source}</summary>
    <p><b>Why it matters</b> {recommendation.why}</p><p><b>Suggested action</b> {recommendation.fix}</p>
    {recommendation.example && <pre><code>{recommendation.example}</code></pre>}
  </details>
}

function RecommendedIssue({ issue, recommendation }) {
  return <div className="recommended-issue"><IssueCard issue={issue} /><RecommendationDetails recommendation={recommendation} /></div>
}

function RecommendedActions({ recommendations }) {
  if (!recommendations) return <section className="recommended"><h3>Recommended Actions</h3><p>Recommendations are unavailable for this older report.</p></section>
  return <section className="recommended" aria-label="Recommended Actions"><h3>Recommended Actions</h3>
    <p>{recommendations.note} Prioritized by severity, then estimated user impact.</p>
    {recommendations.items.length ? <ol>{recommendations.items.slice(0, 10).map((item) => <li key={item.id}>
      <div className="check-title"><b>{item.type}</b><span className={`badge severity-${item.severity.toLowerCase()}`}>{item.severity}</span></div>
      <p>{item.description}</p><RecommendationDetails recommendation={item} />
    </li>)}</ol> : <p>No detected issues triggered recommendations.</p>}
    {recommendations.items.length > 10 && <p>Showing the first 10 of {recommendations.items.length} actions. Individual findings include their own recommendations.</p>}
  </section>
}

function QualityScoreSection({ quality }) {
  if (!quality) return <section className="quality-score"><h3>Overall quality score</h3><p>Score unavailable for this older report.</p></section>
  return <section className="quality-score" aria-label="Overall quality score">
    <div className="quality-heading"><div><h3>Overall quality score</h3><p>{quality.rating}</p></div><strong>{quality.score === null ? 'Incomplete' : `${quality.score}/100`}</strong></div>
    <div className="quality-categories">{Object.entries(quality.categories).map(([name, category]) => <article key={name}>
      <div className="check-title"><b>{name}</b><strong>{category.score === null ? 'Incomplete' : `${category.score}/100`}</strong></div>
      <p>Weight {Math.round(quality.weights[name] * 100)}%</p><ul>{category.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
    </article>)}</div>
    <details><summary>Scoring method</summary><ul>{quality.methodology.map((line) => <li key={line}>{line}</li>)}</ul></details>
    <h4>Highest-priority issues</h4>{quality.priorityIssues.length ? <ol className="priority-list">{quality.priorityIssues.map((issue, index) => <li key={index}><b>{issue.type}</b> <span className={`badge severity-${issue.severity.toLowerCase()}`}>{issue.severity}</span><p>{issue.description}</p><p><b>Suggested fix</b> {issue.fix}</p></li>)}</ol> : <p>No prioritized issues were recorded.</p>}
  </section>
}

function AccessibilitySection({ audit, recommendationFor }) {
  if (!audit) return <section className="accessibility"><h3>Accessibility</h3><p>Audit unavailable for this run. The page may not have loaded or this report may predate the audit.</p></section>
  return <section className="accessibility" aria-label="Accessibility audit">
    <h3>Accessibility</h3>
    <div className="audit-stats"><div><strong>{audit.score === null ? 'Unavailable' : `${audit.score}/100`}</strong><span>Preliminary score</span></div><div><strong>{audit.totalIssues}</strong><span>Findings</span></div></div>
    <p>Preliminary score based on the share of evaluated rules that passed ({audit.evaluatedRules} of {audit.totalRules} evaluated). This is not official WCAG certification.</p>
    <ul className="audit-rules">{audit.rules.map((rule) => <li key={rule.name}><span>{rule.name}</span><span>{rule.status}{rule.count ? ` · ${rule.count}` : ''}</span></li>)}</ul>
    {audit.findings.map((issue, index) => <RecommendedIssue issue={issue} recommendation={recommendationFor(issue)} key={index} />)}
    {audit.totalIssues > audit.findings.length && <p>Showing up to 50 examples per rule.</p>}
  </section>
}

function PerformanceSection({ performance }) {
  if (!performance?.available) return <section className="performance"><h3>Performance</h3><p>{performance?.reason || 'Performance metrics were unavailable for this run.'}</p></section>
  const ms = (value) => value == null ? 'Unavailable' : `${value.toLocaleString()} ms`
  const bytes = (value) => value == null ? 'Unavailable' : `${(value / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KiB`
  const metrics = [
    ['HTTP status', performance.responseStatus ?? 'Unavailable'],
    ['Navigation to DOM', ms(performance.navigationToDomMs)],
    ['DOM Content Loaded', ms(performance.domContentLoadedMs)],
    ['Full load', ms(performance.loadMs)],
    ['Resources observed', performance.resourceCount],
    ['Visible transfer size', bytes(performance.transferBytes)],
  ]
  return <section className="performance" aria-label="Performance analysis"><h3>Performance</h3>
    <div className="metric-grid">{metrics.map(([label, value]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div>
    <p>Navigation to DOM is measured by the server. Milestones and resource sizes come from the browser. Transfer size is visible for {performance.resourcesWithVisibleSize} of {performance.resourceCount} observed resources.</p>
    <h4>Slow resources ({performance.slowResourceCount})</h4><p>Threshold {performance.slowThresholdMs} ms. Showing up to 20.</p>
    {performance.slowResources.map((resource, index) => <div className="resource-row" key={index}><span>{resource.url}</span><b>{ms(resource.durationMs)}</b></div>)}
    <h4>Failed requests ({performance.failedRequestCount})</h4>
    {performance.failedRequests.map((request, index) => <div className="resource-row" key={index}><span>{request.url}</span><b>{request.error}</b></div>)}
    <h4>Recommendations</h4>{performance.recommendations.length ? <ul>{performance.recommendations.map((recommendation) => <li key={recommendation}>{recommendation}</li>)}</ul> : <p>No recommendations triggered by the available measurements.</p>}
  </section>
}

function App() {
  const [url, setUrl] = useState('')
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const [history, setHistory] = useState(readHistory)
  const urlInput = useRef(null)
  const resultsHeading = useRef(null)
  const resultsPanel = useRef(null)

  function recommendationFor(issue) {
    const index = report?.issues?.findIndex((item) => item.type === issue.type && item.description === issue.description && item.evidence === issue.evidence)
    return report?.recommendations?.items.find((item) => item.issueIndex === index && index >= 0)
  }

  function startAnotherTest() {
    setReport(null)
    setUrl('')
    setError('')
    setPdfError('')
    urlInput.current?.focus()
  }

  async function runTests(target) {
    setError('')
    setPdfError('')
    setReport(null)
    setRunning(true)
    setUrl(target)
    try {
      const response = await fetch(`${apiUrl}/api/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target.trim() }),
      })
      let data
      try { data = await response.json() } catch { throw new Error('The API returned an unreadable response. Check the server logs and retry.') }
      if (!response.ok) throw new Error(data.error || 'The check could not be completed.')
      setReport(data)
      const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
      const entries = [{ id, report: data }, ...history].slice(0, HISTORY_LIMIT)
      setHistory(entries)
      saveHistory(entries)
    } catch (err) {
      setError(err instanceof TypeError ? 'Cannot reach the API. Check that the server is running.' : err.message)
    } finally {
      setRunning(false)
    }
  }

  function openHistory(entry) {
    setReport(entry.report)
    setUrl(entry.report.url)
    setError('')
    setPdfError('')
    // The report is above the history list, so bring it into view after selection.
    requestAnimationFrame(() => {
      resultsHeading.current?.focus({ preventScroll: true })
      resultsPanel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function saveFile(blob, filename) {
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
  }

  function downloadReport() {
    saveFile(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }), 'realitycheck-report.json')
  }

  async function downloadPdf() {
    setPdfBusy(true)
    setPdfError('')
    try {
      const response = await fetch(`${apiUrl}/api/report/pdf`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report),
      })
      if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) {
        throw new Error('PDF generation failed. Check the server and try again.')
      }
      saveFile(await response.blob(), 'realitycheck-report.pdf')
    } catch (err) {
      setPdfError(err instanceof TypeError ? 'Cannot reach the API to generate the PDF.' : err.message)
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar"><div className="topbar-inner"><div className="brand"><span className="brand-mark"><Mark /></span>RealityCheck <span className="brand-ai">AI</span></div><span className="workspace">Quality workspace</span></div></header>
      <main>
        <section className="intro">
          <div className="eyebrow"><span className="dot" /> WEBSITE QUALITY</div>
          <h1>Website health check</h1>
          <p>RealityCheck AI opens a website in a real browser and reports loading issues, broken internal links, missing image descriptions, and console errors. Review the findings and export a report.</p>
          <div className="demo-action"><button className="secondary" disabled={running || pdfBusy} onClick={() => runTests(DEMO_URL)}>Try Demo</button><span>Runs a live check on example.com</span></div>
        </section>
        <section className="panel input-panel" aria-labelledby="target-heading">
          <div className="panel-heading"><span className="step">01</span><div><h2 id="target-heading">Choose a website</h2><p>Enter a full URL to start a browser check.</p></div></div>
          <form onSubmit={(event) => { event.preventDefault(); runTests(url) }}>
            <label htmlFor="website-url">Website URL</label>
            <div className="input-row"><input ref={urlInput} id="website-url" type="url" placeholder="https://example.com" value={url} onChange={(event) => setUrl(event.target.value)} required disabled={running || pdfBusy} /><button type="submit" disabled={running || pdfBusy}>{running ? 'Running tests…' : 'Run Tests'} <span aria-hidden="true">→</span></button></div>
          </form>
          {error && <div className="error" role="alert"><p>{error}</p><button className="secondary retry" onClick={() => runTests(url)}>Try again</button></div>}
        </section>
        <section ref={resultsPanel} className="panel results-panel" aria-live="polite" aria-labelledby="results-heading">
          <div className="results-heading"><div className="panel-heading"><span className="step">02</span><div><h2 ref={resultsHeading} id="results-heading" tabIndex={-1}>Check results</h2><p>{report ? report.url : 'Review findings and evidence from your run.'}</p></div></div>{report && <div className="actions"><button className="secondary" disabled={pdfBusy} onClick={() => runTests(report.url)}>Run again</button><button className="secondary" disabled={pdfBusy} onClick={startAnotherTest}>Run Another Test</button><button className="secondary" onClick={downloadReport}>Download JSON</button><button disabled={pdfBusy} onClick={downloadPdf}>{pdfBusy ? 'Generating PDF…' : 'Download PDF Report'}</button></div>}</div>
          {pdfError && <p className="error" role="alert">{pdfError}</p>}
          {!report ? <div className="empty" role="status">{running ? <div className="spinner" aria-hidden="true" /> : <div className="empty-icon"><Mark /></div>}<strong>{running ? 'Checking your website' : 'No results yet'}</strong><p>{running ? 'Loading the page and checking links, images, and browser errors. This may take a minute.' : 'Run a test to see your website’s quality report here.'}</p>{running && <div className="progress-track" role="progressbar" aria-label="Website checks in progress"><span /></div>}</div> : <>
            <QualityScoreSection quality={report.qualityScore} />
            <RecommendedActions recommendations={report.recommendations} />
            <div className="counts">{['Passed', 'Failed', 'Warning'].map((status) => <div className={`count ${status.toLowerCase()}`} key={status}><strong>{report.summary?.[status] ?? report.checks.filter((check) => check.status === status).length}</strong><span>{status === 'Warning' ? 'Warnings' : status}</span></div>)}</div>
            <div className="checks">{report.checks.map((check) => <article className="check" key={check.name}><div className="check-title"><h3>{check.name}</h3><span className={`badge ${check.status.toLowerCase()}`}>{check.status}</span></div><p>{check.description}</p>{check.fix && <p className="fix"><b>Suggested fix</b> {check.fix}</p>}</article>)}</div>
            <AccessibilitySection audit={report.accessibility} recommendationFor={recommendationFor} />
            <PerformanceSection performance={report.performance} />
            {report.issues?.filter((issue) => issue.category !== 'Accessibility').length > 0 ? <section className="issues" aria-label="Individual issues"><h3>Other issues</h3>{report.issues.filter((issue) => issue.category !== 'Accessibility').map((issue, index) => <RecommendedIssue issue={issue} recommendation={recommendationFor(issue)} key={index} />)}</section> : <p className="no-issues">{report.checks.every((check) => check.status === 'Passed') ? 'No issues detected in the completed checks.' : 'No other issues were included in this report.'}</p>}
            {report.screenshot && <figure className="screenshot"><figcaption>Page screenshot</figcaption><img src={report.screenshot} alt="Screenshot of the tested page" /></figure>}
          </>}
        </section>
        {history.length > 0 && <section className="panel history" aria-labelledby="history-heading"><div className="panel-heading"><span className="step">03</span><div><h2 id="history-heading">Recent runs</h2><p>Up to five reports from this browser tab.</p></div></div><ul>{history.map((entry) => <li key={entry.id}><div><strong>{entry.report.url}</strong><p>{new Date(entry.report.checkedAt).toLocaleString()}</p></div><button className="secondary" disabled={running || pdfBusy} onClick={() => openHistory(entry)}>View report</button></li>)}</ul></section>}
      </main>
      <footer>RealityCheck AI <span>·</span> Website quality workspace</footer>
    </div>
  )
}

export default App
