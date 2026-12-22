# RealityCheck AI

RealityCheck AI is a browser-powered website quality dashboard. It checks a page in Chromium, explains the findings, and creates downloadable reports for developers and website owners.

## Project links

- [GitHub repository](https://github.com/Shreya-Variya/RealityCheck-AI)
- Live dashboard — https://realitycheck-ai-wd.netlify.app/
- API — https://realitycheck-ai-qsdp.onrender.com/

The public deployment and its end-to-end workflow have not been verified in this repository.

## What it does

- **Website checks** — reports page loading, broken internal links, missing image alt attributes, and browser console errors.
- **Accessibility audit** — checks image alt attributes, form labels, accessible button and link names, document title and language, and duplicate IDs.
- **Performance analysis** — displays navigation and load milestones, HTTP status, resource counts, visible transfer sizes, slow resources, and failed requests.
- **Quality score** — combines functionality, accessibility, and performance into a documented 0–100 score when all categories are complete.
- **Recommended Actions** — prioritizes findings by severity and estimated impact. Rules work by default, with optional OpenAI suggestions and automatic fallback.
- **Report exports** — downloads JSON and a PDF with findings, recommendations, scores, and screenshot evidence when available.
- **Recent runs** — reopens up to five reports in the current browser tab.

## How it works

1. Enter a permitted website URL or select **Try Demo**.
2. The React dashboard sends the URL to the Express API.
3. Playwright opens the page in Chromium and collects observations.
4. The backend calculates scores and generates recommendations from the findings.
5. Review the dashboard and download the JSON or PDF report.

## Technology

React, Vite, CSS, Node.js, Express, Playwright, and Chromium. The optional OpenAI integration runs on the backend. Recent reports use browser session storage.

## Run locally

Use Node.js 22.12 or newer and npm. From the repository root, install the locked dependencies and Chromium.

```powershell
npm ci --prefix server
npm ci --prefix client
cd server
npx playwright install chromium
cd ..
```

On Linux, install Chromium's system dependencies with `npx playwright install --with-deps chromium` from `server/`.

Start the API in one terminal.

```powershell
npm start --prefix server
```

Start the dashboard in a second terminal.

```powershell
npm run dev --prefix client
```

Open [http://localhost:5173](http://localhost:5173). The API defaults to `http://localhost:5000`.

## Configuration

Use `server/.env.example` and `client/.env.example` as templates for local environment files.

| Variable         | Purpose                                           |
| ---------------- | ------------------------------------------------- |
| `PORT`           | API listening port, default 5000                  |
| `CLIENT_ORIGIN`  | Dashboard origin, default `http://localhost:5173` |
| `VITE_API_URL`   | API base URL used by the frontend build           |
| `OPENAI_API_KEY` | Optional server-side OpenAI key                   |
| `OPENAI_MODEL`   | Optional model override                           |

Without an API key, recommendations use predefined rules. Provider failures also fall back to rules. AI requests may incur usage charges. Keep local environment files out of Git.

## Quality scoring

The overall score weights functionality at 40%, accessibility at 35%, and performance at 25%. It is rounded to the nearest integer. A category with required missing measurements is incomplete, and the overall score is withheld.

- **Functionality** starts at 100. Failed page loading, broken-link, and console checks deduct 25, 25, and 10 points respectively. Warnings deduct half, rounded up.
- **Accessibility** deducts 25 points per High finding, 10 per Medium, and 3 per Low. Duplicate ID groups count once each.
- **Performance** deducts 10, 25, or 50 points for full load over 2, 4, or 8 seconds respectively. Slow resources deduct 5 each, capped at 25. Failed requests deduct 10 each, capped at 30.

Scores are floored at zero. Ratings are Excellent (90–100), Good (75–89), Needs Improvement (50–74), and Poor (0–49). These are preliminary heuristics, not official accessibility certification.

## Verify locally

```powershell
npm run lint --prefix client
npm run build --prefix client
npm test --prefix server
node server/scripts/ui-smoke.js
```

The smoke test starts temporary servers on ports 5000 and 5173. Stop any existing development servers first. It checks the dashboard, report downloads, reruns, and session history.

## Demo walkthrough

1. Start both servers and select **Try Demo**.
2. Review the summary, quality score, accessibility findings, and performance metrics.
3. Open **Recommended Actions** and inspect the suggested fixes.
4. Download the PDF and JSON reports.
5. Select **Run Another Test** or reopen a report under **Recent runs**.

## Scope and limitations

Checks inspect one page and up to 20 same-origin links. Browser timing and transfer sizes can be unavailable, and results vary with network conditions. The accessibility audit does not establish full WCAG compliance. History is limited by browser session storage.

The current API lacks private-network and redirect destination protections. It is intended for local use and should not be exposed as a public service until those limitations have been resolved and reviewed. Check only websites you have permission to inspect.

## Repository layout

```text
client/             React dashboard and Vite configuration
server/             Express API, browser checks, scoring, and reports
server/scripts/     Browser and dashboard smoke tests
```
