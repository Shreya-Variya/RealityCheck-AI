# RealityCheck AI

See [Deployment preparation](DEPLOYMENT.md) for hosting settings, Chromium setup, and deployment limitations. No live deployment has been performed.

RealityCheck AI is a local website quality dashboard built with React, Vite, Express, and Playwright. It checks page loading, image alt attributes, internal links, and browser errors. Reports include individual issues with severity, evidence, suggested fixes, a check summary, and a screenshot when capture succeeds.

The preliminary accessibility audit checks image alt attributes, form control names, button and link names, document title and language, and duplicate IDs. Findings appear in the dashboard and PDF. Its score is the percentage of evaluated rules that passed, with each rule weighted equally. It is not official WCAG certification.

The performance section reports HTTP status, navigation-to-DOM time, DOM Content Loaded and full-load milestones, observed resource counts, visible transfer sizes, slow resources, and failed requests. The PDF includes the same measurements and rule-based recommendations.

## Overall quality score

The dashboard and PDF show a weighted score only when all three categories are complete. Functionality contributes 40%, accessibility 35%, and performance 25%. The result is rounded to the nearest integer. Excellent starts at 90, Good at 75, Needs Improvement at 50, and Poor is below 50.

- Functionality starts at 100. Failed page loading, broken-link, and console checks deduct 25, 25, and 10 points respectively. Warnings deduct half the corresponding amount, rounded up. Unavailable required checks make the category incomplete.
- Accessibility starts at 100 and deducts 25 points per High, 10 per Medium, and 3 per Low finding. Duplicate ID groups count once each. An incomplete rule makes the category incomplete.
- Performance starts at 100. Full load over 2, 4, or 8 seconds deducts 10, 25, or 50 points respectively. Each slow resource (at least 1,000 ms) deducts 5 points, capped at 25. Each failed request deducts 10, capped at 30. Missing full-load or resource measurements make the category incomplete.

Category scores are floored at zero. The score is a preliminary heuristic, sensitive to the page and test environment. The report explains deductions and lists up to ten issues in severity order.

## Recommended Actions

Each detected issue gets an explanation, suggested action, and an example where useful. Actions are ordered by severity and an estimated impact ranking. The dashboard and PDF identify whether each suggestion came from **Rules** or **AI**. Recommendations never change the recorded checks or scores.

Rules work by default. To optionally use OpenAI, set `OPENAI_API_KEY` in the server environment or `server/.env` and restart the API. Set `OPENAI_MODEL` to override the default `gpt-4o-mini`. The key stays on the server. The API receives the type, severity, and a short description of up to 20 prioritized findings. Screenshots, URLs, evidence, and raw browser console messages are omitted from the request. API usage may incur charges. Failed or incomplete responses fall back to rules, as do findings beyond the AI limit.

AI suggestions are advisory and should be reviewed before applying them. See the [Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses) for the provider response format.

## Technology

- React and Vite for the dashboard
- Node.js and Express for the API
- Playwright and Chromium for browser checks and PDF generation
- Browser session storage for recent reports

## Start locally

Use a current Node.js release and npm. From the repository root, install dependencies if they are not already present.

```powershell
cd server
npm install
npx playwright install chromium
npm start
```

In a second terminal, from the repository root, run the frontend.

```powershell
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. Enter a full HTTP or HTTPS URL you have permission to check and select **Run Tests**. Use **Download JSON** or **Download PDF Report** to save the report, or **Run again** to repeat it. The PDF includes the check summary, issues grouped by severity, suggested fixes, and the screenshot when available. **Recent runs** lets you reopen up to five reports in the current tab.

The API listens on `http://localhost:5000` by default. Set `PORT` and `CLIENT_ORIGIN` in the server environment to change the listening port and allowed browser origin. Set `VITE_API_URL` in `client/.env.local` to change the API address.

## Demo workflow

1. Start both servers and open `http://localhost:5173`.
2. Select **Try Demo** for a live check of `https://example.com`, or enter a full URL for a website you have permission to check and select **Run Tests**.
3. Review the check counts, issue cards, and screenshot. The demo page may have no detected issues.
4. Select **Download PDF Report** or **Download JSON** and open the downloaded file.
5. Select **Run again** to repeat the check, **Run Another Test** to enter a new URL, or reopen a report under **Recent runs**.

The local smoke test also runs against a temporary page with a broken link, missing alt text, and a console error. This provides a repeatable demonstration of issue reporting.

## Verification

```powershell
cd client
npm run lint
npm run build
```

From the repository root, run the backend integration tests and the local dashboard smoke test after installing Chromium.

```powershell
npm test --prefix server
node server/scripts/ui-smoke.js
```

To check a public page you have permission to test, run `node server/scripts/public-smoke.js https://example.com` from the repository root. To exercise the dashboard against a public page, run `node server/scripts/ui-smoke.js https://example.com` with ports 5000 and 5173 free.

Run `node server/scripts/ui-smoke.js --demo` to verify the **Try Demo** button and the new-test flow with a temporary local page.

The smoke test uses ports 5000 and 5173 and starts a temporary test page. It verifies JSON and PDF downloads, reruns, and session history. Stop any running development servers before running it. PDF generation uses the same Playwright Chromium installation as website checks.

## Scope and limitations

Checks inspect one page. Link checks cover up to 20 unique same-origin HTTP links, with a five-second timeout per request. Page navigation has a 15-second timeout. Authentication, rate limits, and transient failures can affect results. Missing alt attributes are reported as warnings because decorative images may need empty alt text. Issue severities are heuristic and should be reviewed in context.

The audit uses Playwright role names for common controls and a label heuristic for specialized inputs. Generic titles are flagged using a small predefined list. It does not replace manual accessibility testing, inspect all frames or shadow trees, or assess visual contrast and keyboard navigation. Incomplete rules are excluded from the score, and up to 50 examples per rule are shown. Failed page loads have no audit score.

Performance milestones come from browser navigation timing. Navigation-to-DOM is server wall time around Playwright navigation and includes automation overhead. Resource timing is a single observation after waiting up to five seconds for the load event following DOM Content Loaded. The browser buffer is limited to 2,000 entries. Transfer sizes can be unavailable for cached or cross-origin resources, so the visible total may be incomplete. Resources of at least 1,000 ms are flagged for review, with up to 20 examples shown. Recommendations are heuristics and do not establish causation.

Recent reports are stored in browser session storage when space is available. Large screenshots can reduce the number retained after a reload. History is not shared across tabs or stored on the server.

This MVP is intended for local use. The API does not implement private-network or redirect destination filtering. Do not expose it as a public service. Test only websites you are authorized to inspect. No database is configured.
