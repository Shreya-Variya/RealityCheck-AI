require('dotenv').config()
const express = require('express')
const cors = require('cors')
const { runCheck } = require('./checks')
const { renderPdf } = require('./pdf-report')

const app = express()
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }))
app.get('/health', (req, res) => res.json({ status: 'ok' }))
app.post('/api/report/pdf', express.json({ limit: '8mb' }), async (req, res) => {
  if (!req.body || typeof req.body.url !== 'string' || !Array.isArray(req.body.checks)) {
    return res.status(400).json({ error: 'A test report with a URL and checks is required.' })
  }
  try {
    const pdf = await renderPdf(req.body)
    return res.type('application/pdf').attachment('realitycheck-report.pdf').send(pdf)
  } catch (error) {
    console.error('PDF generation failed:', error.message)
    return res.status(503).json({ error: 'Could not generate the PDF. Check Chromium and retry.' })
  }
})
app.use(express.json({ limit: '16kb' }))

app.post('/api/check', async (req, res) => {
  let url
  try {
    if (typeof req.body?.url !== 'string') throw new Error()
    url = new URL(req.body.url)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error()
  } catch {
    return res.status(400).json({ error: 'Enter a valid HTTP or HTTPS URL.' })
  }

  try {
    return res.json(await runCheck(url.href))
  } catch (error) {
    console.error('Browser check failed:', error.message)
    return res.status(503).json({ error: 'The browser could not complete the check. Verify Chromium is installed and try again.' })
  }
})

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError) return res.status(400).json({ error: 'Invalid JSON request.' })
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large to process.' })
  return next(error)
})

if (require.main === module) {
  const port = process.env.PORT || 5000
  app.listen(port, '0.0.0.0', () => console.log(`RealityCheck API listening on port ${port}`))
}

module.exports = { app }
