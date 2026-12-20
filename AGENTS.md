# Repository Guidelines

## Project Structure & Module Organization

RealityCheck AI is split into `client/` and `server/`. The React and Vite frontend lives in `client/src/`, with the entry point in `main.jsx`, the main component in `App.jsx`, and styles in `App.css` and `index.css`. Place imported images in `client/src/assets/` and directly served files in `client/public/`.

The `server/` package contains the Express entry point in `index.js` and browser checks in `checks.js`. Integration tests live in `checks.test.js` and the dashboard smoke test in `server/scripts/`. Keep each package’s lockfile alongside its `package.json`.

## Build, Test, and Development Commands

Run commands from the indicated package directory.

- `cd client; npm install` installs frontend dependencies.
- `npm run dev` starts the Vite development server from `client/`.
- `npm run build` creates the production frontend build in `client/dist/`.
- `npm run lint` runs ESLint on the frontend.
- `cd server; npm install` installs backend dependencies.
- `npx playwright install chromium` installs the browser used by Playwright.

Run `npm start` from `server/` to start the API. Use `npm run dev` there for automatic restarts.

## Coding Style & Naming Conventions

Follow the existing JavaScript and JSX style, using two-space indentation. Name React components in PascalCase and variables and functions in camelCase. Keep component styles near their components. Follow `client/eslint.config.js` and run the linter before submitting changes.

## Testing Guidelines

Run `npm test` from `server/` for Node’s test runner and Playwright integration checks. Run `node server/scripts/ui-smoke.js` from the root to verify the dashboard and download. Use descriptive names such as `page-load.test.js`. Cover successful runs, invalid inputs, timeouts, and report output. Use only websites you own or have permission to test.

## Commit & Pull Request Guidelines

Recent commits use short, imperative summaries such as `Add project requirements and development plan`. Keep commits focused. In pull requests, describe the change, list verification commands and results, link relevant issues, and include screenshots for dashboard changes.
