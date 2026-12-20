const http = require('node:http')
const { app } = require('../index')

async function main() {
  const target = process.argv[2]
  if (!target) throw new Error('Supply a public URL you have permission to check.')
  const server = http.createServer(app)
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/check`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: target }),
    })
    const report = await response.json()
    if (!response.ok) throw new Error(report.error || `API returned ${response.status}`)
    console.log(JSON.stringify({ url: report.url, summary: report.summary, checks: report.checks.map(({ name, status, description }) => ({ name, status, description })), issueCount: report.issues.length, screenshot: Boolean(report.screenshot) }, null, 2))
    if (report.checks.find((check) => check.name === 'Page loading')?.status !== 'Passed') process.exitCode = 1
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1 })
