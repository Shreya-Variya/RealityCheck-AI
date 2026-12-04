# RealityCheck AI 🔍

### Find Website Problems Before Your Users Do

RealityCheck AI is a web application that helps developers identify common website issues through automated browser testing. Enter a website URL, run checks, and review the results in one dashboard.

## 🚨 The Problem

A website may look perfect but still contain broken links, browser errors, or accessibility issues. Finding these problems manually takes time, and some issues can go unnoticed until users encounter them.

## 💡 Our Solution

RealityCheck AI automates common website checks using browser automation. It collects actual test results, presents issues clearly, and provides practical suggestions to help developers investigate and fix them.

## ✨ Key Features

- **Website Availability:** Check whether a page loads successfully or times out.
- **Broken Link Detection:** Identify links that return errors where practical.
- **Accessibility Checks:** Find images missing alternative text.
- **Browser Error Detection:** Capture JavaScript console errors during testing.
- **Screenshot Evidence:** Capture browser screenshots to help inspect the tested page.
- **Test Results Dashboard:** View passed checks, failures, and warnings.
- **Suggested Fixes:** Display actionable recommendations for identified issues.
- **Exportable Reports:** Download test results as a JSON file.

_Features listed above describe the intended MVP. Keep only the features that are implemented and tested in the submitted version._

## 👥 Who Is It For?

- Web developers who want to check their websites quickly.
- Students learning web development and debugging.
- Small teams that need a simple first-pass website quality check.
- Website owners who want to spot common issues before release.

## ⚙️ Technology Stack

| Technology   | Purpose                               |
| ------------ | ------------------------------------- |
| React + Vite | Frontend and dashboard                |
| Tailwind CSS | Interface styling                     |
| Node.js      | Backend runtime                       |
| Express.js   | API and request handling              |
| Playwright   | Browser automation and website checks |
| MongoDB      | Optional storage for test history     |

## 🔄 How It Works

1. Enter a permitted website URL.
2. Click **Run Tests**.
3. The backend validates the target and starts browser checks.
4. Playwright inspects the page and collects available evidence.
5. The dashboard displays the results, findings, and suggested fixes.
6. Download the report for further review.

## 🚀 Getting Started

### Prerequisites

- Node.js and npm
- Git
- A Chromium browser installed through Playwright

### Installation

Clone the repository:

```bash
git clone https://github.com/Shreya-Variya/RealityCheck-AI.git
cd RealityCheck-AI
```

Install frontend dependencies:

```bash
cd client
npm install
npm run dev
```

In a separate terminal, install and start the backend:

```bash
cd server
npm install
npx playwright install chromium
npm start
```

Make sure the backend's `package.json` defines the correct start script and that the frontend is configured with the correct API URL.

Open the local frontend address shown in the terminal.

## 🧪 Testing

Use a website you own or have permission to test.

Verify that:

- A valid URL starts a test run.
- Invalid URLs and timeouts produce clear errors.
- Test results reflect actual browser checks.
- Findings and screenshots appear correctly.
- The report downloads successfully.

## 🔐 Safety and Limitations

- Only test websites you are authorized to inspect.
- The backend must block private-network and internal IP targets and re-check redirect destinations to reduce server-side request forgery (SSRF) risks.
- Automated checks cover only the issues they are designed to detect; they cannot guarantee that a website is bug-free.
- A missing image alternative-text attribute is a potential accessibility issue, not automatically proof that the image is inaccessible.
- Broken-link checks can be affected by authentication, rate limits, and websites that block automated requests.

## 🌟 What Makes RealityCheck AI Useful?

RealityCheck AI brings several common website checks into one simple workflow. Instead of manually searching through browser errors and links, developers can review findings and supporting evidence together.

The goal is to make initial website testing faster, clearer, and easier to act on.

## 🛣️ Future Improvements

- Responsive layout testing across desktop and mobile sizes.
- Historical test runs and before-and-after comparisons.
- More accessibility checks.
- AI-assisted explanations and code-level fix suggestions.
- Continuous testing integrated into development workflows.

## 👨‍💻 Project Information

**Project:** RealityCheck AI  
**Category:** Web Development / Developer Tools  
**Built with:** React, Node.js, Express.js, and Playwright  
**Purpose:** Demonstrate how automated browser testing can help developers identify common website problems.

---
