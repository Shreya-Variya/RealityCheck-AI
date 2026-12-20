FROM mcr.microsoft.com/playwright:v1.65.2-noble

WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.js checks.js accessibility.js performance.js quality-score.js recommendations.js pdf-report.js ./

EXPOSE 5000
CMD ["npm", "start"]
