const MAX_FINDINGS = 50

function describeElements(elements) {
  return {
    count: elements.length,
    evidence: elements.slice(0, 50).map((element) => {
      const id = element.id ? `#${element.id}` : ''
      const type = element.getAttribute('type')
      const tag = element.tagName.toLowerCase()
      const source = tag === 'img' ? element.getAttribute('src') : null
      const href = tag === 'a' ? element.getAttribute('href') : null
      return `<${tag}${id}${type ? ` type="${type}"` : ''}${source ? ` src="${source}"` : ''}${href ? ` href="${href}"` : ''}>`.slice(0, 250)
    }),
  }
}

async function auditAccessibility(page) {
  const rules = []
  const findings = []
  async function rule(name, severity, description, fix, inspect) {
    let timer
    try {
      const result = await Promise.race([
        inspect(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Audit timed out')), 5000) }),
      ])
      rules.push({ name, severity, status: result.count ? 'Warning' : 'Passed', count: result.count })
      result.evidence.slice(0, MAX_FINDINGS).forEach((evidence) => findings.push({
        type: name, severity, description, fix, evidence, category: 'Accessibility',
      }))
    } catch {
      rules.push({ name, severity, status: 'Incomplete', count: null })
    } finally {
      clearTimeout(timer)
    }
  }

  await rule('Image alt text', 'Medium', 'Image has no alt attribute.',
    'Add descriptive alt text to informative images. Use alt="" for decorative images.', () => page.locator('img:not([alt])').evaluateAll(describeElements))

  await rule('Form labels', 'Medium', 'A form control has no accessible name.',
    'Associate a visible label using for and id, or provide an appropriate aria-label.', async () => {
      const roles = ['textbox', 'searchbox', 'combobox', 'listbox', 'checkbox', 'radio', 'spinbutton', 'slider']
      // Handle specialized inputs separately from the role-based locators.
      const specialTypes = ['password', 'date', 'time', 'datetime-local', 'file', 'color', 'month', 'week']
      const specialSelector = specialTypes.map((type) => `input[type="${type}"]`).join(', ')
      const regular = page.locator('input, select, textarea').and(page.locator(`:not(${specialSelector})`))
      const controls = regular.and(page.getByRole(roles[0], { name: /^$/ }))
      const others = roles.slice(1).map((role) => regular.and(page.getByRole(role, { name: /^$/ })))
      const special = await page.locator(specialSelector).evaluateAll((elements) => elements.filter((element) => {
        const labelledBy = (element.getAttribute('aria-labelledby') || '').split(/\s+/).some((id) => id && document.getElementById(id)?.textContent.trim())
        return element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden' && !labelledBy && !element.getAttribute('aria-label')?.trim() &&
          ![...element.labels || []].some((label) => label.textContent.trim()) && !element.title.trim()
      }).map((element) => `<input${element.id ? `#${element.id}` : ''} type="${element.type}">`))
      const results = await Promise.all([controls, ...others].map((locator) => locator.evaluateAll(describeElements)))
      return { count: special.length + results.reduce((sum, result) => sum + result.count, 0), evidence: [...special, ...results.flatMap((result) => result.evidence)] }
    })

  for (const role of ['button', 'link']) {
    await rule(`Unnamed ${role}s`, 'Medium', `A ${role} has no accessible name.`,
      `Add descriptive text or an appropriate accessible name to the ${role}.`,
      () => page.getByRole(role, { name: /^$/ }).evaluateAll(describeElements))
  }

  await rule('Document title', 'Medium', 'The document title is missing or generic.',
    'Set a concise title that describes this page in the document head.', () => page.evaluate(() => {
      const title = document.title.trim()
      const invalid = !title || /^(untitled|document|page|home)$/i.test(title)
      return { count: invalid ? 1 : 0, evidence: invalid ? [title || '(empty title)'] : [] }
    }))

  await rule('Document language', 'Medium', 'The document language is missing or invalid.',
    'Set a valid language tag on the html element, such as lang="en".', () => page.evaluate(() => {
      const lang = document.documentElement.getAttribute('lang')?.trim() || ''
      let valid = false
      try { valid = Boolean(lang && Intl.getCanonicalLocales(lang).length) } catch { /* Invalid language tag. */ }
      return { count: valid ? 0 : 1, evidence: valid ? [] : [lang || '(missing lang)'] }
    }))

  await rule('Duplicate IDs', 'Low', 'An element ID is used more than once.',
    'Give each element a unique ID and update references to it.', () => page.evaluate(() => {
      const counts = new Map()
      for (const element of document.querySelectorAll('[id]')) {
        if (element.id) counts.set(element.id, (counts.get(element.id) || 0) + 1)
      }
      const duplicates = [...counts].filter(([, count]) => count > 1)
      return { count: duplicates.length, evidence: duplicates.slice(0, 50).map(([id, count]) => `${id} (${count} elements)`) }
    }))

  const evaluated = rules.filter((item) => item.status !== 'Incomplete')
  const passed = evaluated.filter((item) => item.status === 'Passed').length
  return {
    rules, findings, totalIssues: rules.reduce((sum, item) => sum + (item.count || 0), 0),
    evaluatedRules: evaluated.length, totalRules: rules.length,
    score: evaluated.length ? Math.round(passed / evaluated.length * 100) : null,
  }
}

module.exports = { auditAccessibility }
