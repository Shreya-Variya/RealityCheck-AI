const SLOW_RESOURCE_MS = 1000
const MAX_DETAILS = 20

async function collectPerformance(page, responseStatus, navigationToDomMs, failures) {
  let loadCompleted = true
  try {
    await page.waitForLoadState('load', { timeout: 5000 })
  } catch {
    loadCompleted = false
  }

  try {
    let timer
    let timing
    try {
      timing = await Promise.race([
        page.evaluate(() => {
          const navigation = performance.getEntriesByType('navigation')[0]
          const resources = performance.getEntriesByType('resource').map((entry) => ({
            url: entry.name, durationMs: Math.round(entry.duration), transferBytes: entry.transferSize > 0 ? entry.transferSize : null,
          }))
          const elapsed = (end, start) => end > 0 ? Math.round(end - start) : null
          return {
            domContentLoadedMs: navigation ? elapsed(navigation.domContentLoadedEventEnd, navigation.startTime) : null,
            loadMs: navigation ? elapsed(navigation.loadEventEnd, navigation.startTime) : null,
            resources,
          }
        }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Timing collection timed out')), 5000) }),
      ])
    } finally {
      clearTimeout(timer)
    }
    const visibleSizes = timing.resources.filter((resource) => resource.transferBytes !== null)
    const slow = timing.resources.filter((resource) => resource.durationMs >= SLOW_RESOURCE_MS).sort((a, b) => b.durationMs - a.durationMs)
    const recommendations = []
    if (!loadCompleted || timing.loadMs === null) recommendations.push('Full load timing was unavailable within the observation window. Review resources that continue loading after DOM content is ready.')
    if (slow.length) recommendations.push(`Review the ${slow.length} observed resource(s) taking at least ${SLOW_RESOURCE_MS} ms. Check whether large assets can be compressed or nonessential assets deferred.`)
    if (visibleSizes.reduce((sum, resource) => sum + resource.transferBytes, 0) >= 2 * 1024 * 1024) recommendations.push('Visible resource transfers total at least 2 MiB. Review image and script sizes for possible reductions.')
    if (failures.count) recommendations.push('Review failed requests and retry the measurement after resolving the reported errors.')
    return {
      available: true, responseStatus, navigationToDomMs, domContentLoadedMs: timing.domContentLoadedMs,
      loadMs: timing.loadMs, loadCompleted: loadCompleted && timing.loadMs !== null,
      resourceCount: timing.resources.length, transferBytes: visibleSizes.length ? visibleSizes.reduce((sum, resource) => sum + resource.transferBytes, 0) : null,
      resourcesWithVisibleSize: visibleSizes.length, slowThresholdMs: SLOW_RESOURCE_MS, slowResourceCount: slow.length,
      slowResources: slow.slice(0, MAX_DETAILS), failedRequestCount: failures.count, failedRequests: [...failures.items],
      recommendations,
    }
  } catch {
    return { available: false, responseStatus, navigationToDomMs, reason: 'Browser timing data could not be collected.' }
  }
}

module.exports = { collectPerformance }
