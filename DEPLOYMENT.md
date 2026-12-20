# Deployment preparation

## Status

The frontend can be built as a static Vite site. The API requires a long-running Node.js process with Playwright Chromium and its Linux libraries. The included `server/Dockerfile` uses the Playwright image matching the installed Playwright version.

The current API does not enforce private-network and redirect destination restrictions. **Do not expose it as a public service.** Public hosting requires a separate security review and appropriate network isolation and destination controls before accepting untrusted URLs. No hosting deployment has been performed or verified.

## Local verification

From the repository root, using Node.js 22.12 or newer:

```powershell
npm ci --prefix server
npx --prefix server playwright install chromium
npm ci --prefix client
npm run lint --prefix client
npm test --prefix server
$env:VITE_API_URL = 'http://localhost:5000'
npm run build --prefix client
```

On Linux, Playwright also needs system libraries. Install them with `npx playwright install --with-deps chromium` from `server/`, or use the included container. Start the API with `npm start --prefix server` and the frontend with `npm run dev --prefix client` in separate terminals. The API health endpoint is `/health`.

## Environment settings

Copy `server/.env.example` to `server/.env` for local use. `PORT` defaults to 5000 and hosting platforms may supply their own value. `CLIENT_ORIGIN` is the frontend origin, including its scheme. The optional `OPENAI_API_KEY` and `OPENAI_MODEL` are server-side settings. Leave the key empty for rule-based recommendations.

Copy `client/.env.example` to `client/.env.local` for local development if needed. Set `VITE_API_URL` to the API base URL before building the frontend. Vite embeds this value in the browser bundle, so rebuild after changing it. Do not put API keys in `VITE_` variables. Local environment files are ignored by Git.

## Vercel frontend

1. Import the repository into Vercel and select `client` as the root directory.
2. Select Vite, use `npm run build` as the build command and `dist` as the output directory.
3. Set `VITE_API_URL` to the HTTPS API URL for the intended environment, then deploy.
4. Set the API's `CLIENT_ORIGIN` to the resulting frontend origin and restart the API. Preview deployments have different origins and require corresponding configuration.

Vercel serves the static frontend here. The browser worker needs a suitable long-running runtime and Chromium installation.

## Render backend

After resolving the public-service limitation above, create a Web Service with the repository's `server` directory as its root and Docker as its runtime. Render can build `server/Dockerfile` from that root. Set `CLIENT_ORIGIN` to the frontend origin, configure optional server variables, and set the health check path to `/health`. Render supplies `PORT`; the API listens on all interfaces. Use the service's HTTPS URL for `VITE_API_URL` and rebuild the frontend.

Render free services can spin down when idle. Browser workloads need sufficient memory and CPU. The native Node runtime may lack Chromium system libraries, so the container is the recommended starting point.

## Railway backend alternative

After resolving the public-service limitation above, create a Railway service from the repository and set its root directory to `server`. Railway detects the Dockerfile in the service root. Set `CLIENT_ORIGIN` and any optional server variables, generate a public HTTPS domain, and use `/health` for the health check. Set `VITE_API_URL` in Vercel to that domain and rebuild. Verify browser runs and PDF generation on the chosen resource plan.

## Platform references

- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Docker on Render](https://render.com/docs/docker)
- [Railway Dockerfiles](https://docs.railway.com/builds/dockerfiles)
- [Playwright browser installation](https://playwright.dev/docs/browsers)
