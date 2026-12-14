import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';

const target = new URL(process.argv[2] ?? 'http://127.0.0.1:3100/');
if (!['http:', 'https:'].includes(target.protocol)) throw new Error('Use an HTTP(S) URL.');
const output = resolve(process.argv[3] ?? 'artifacts/performance/home-load.json');
const sourceCommit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const vinextVersion = JSON.parse(
  readFileSync(new URL('../node_modules/vinext/package.json', import.meta.url), 'utf8'),
).version;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const version = browser.version();
const samples = [];
const failures = [];
const url = target.href;
const startedAt = new Date().toISOString();

try {
  for (let iteration = -3; iteration < 100; iteration++) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const browserErrors = [];
    page.on('pageerror', (error) => browserErrors.push(error.message));
    await page.addInitScript(() => {
      window.__loadMetrics = {};
      let scheduled = false;
      const measurePaint = () => {
        if (
          scheduled ||
          !window.__loadMetrics.readyMs ||
          !performance.getEntriesByName('first-contentful-paint').length
        )
          return;
        scheduled = true;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            window.__loadMetrics.paintedMs = performance.now();
          }),
        );
      };
      new PerformanceObserver(measurePaint).observe({ type: 'paint', buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__loadMetrics.lcpMs = entry.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
      new MutationObserver(() => {
        if (
          !window.__loadMetrics.readyMs &&
          document.querySelector('.book-grid .book-card') &&
          !document.querySelector('.library-section [role=status]')
        ) {
          window.__loadMetrics.readyMs = performance.now();
          measurePaint();
        }
      }).observe(document, { subtree: true, childList: true });
    });
    try {
      const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
      await page.waitForFunction(() => window.__loadMetrics.paintedMs, {
        timeout: 30000,
        polling: 'raf',
      });
      if (response.status() !== 200) throw new Error(`HTTP ${response.status()}`);
      const headers = response.headers();
      const sample = await page.evaluate(() => {
        const navigation = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource');
        return {
          ...window.__loadMetrics,
          ttfbMs: navigation.responseStart,
          domContentLoadedMs: navigation.domContentLoadedEventEnd,
          loadMs: navigation.loadEventEnd,
          fcpMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
          api: resources
            .filter((entry) => entry.name.includes('/api/'))
            .map((entry) => ({
              path: new URL(entry.name).pathname,
              startMs: entry.startTime,
              durationMs: entry.duration,
            })),
          scripts: resources
            .filter((entry) => new URL(entry.name).pathname.endsWith('.js'))
            .map((entry) => ({
              path: new URL(entry.name).pathname,
              decodedBytes: entry.decodedBodySize,
              transferBytes: entry.transferSize,
            })),
          cards: document.querySelectorAll('.book-card').length,
        };
      });
      if (iteration >= 0)
        samples.push({
          iteration: iteration + 1,
          ...sample,
          status: response.status(),
          edge: headers['cf-ray']?.split('-').at(-1),
          cacheStatus: headers['cf-cache-status'] ?? null,
          browserErrors,
        });
    } catch (error) {
      failures.push({
        iteration: iteration + 1,
        error: String(error),
        text: (await page.locator('body').innerText()).slice(0, 500),
      });
    } finally {
      await context.close();
    }
    if (failures.length >= 3) break;
    if (iteration >= 0 && (iteration + 1) % 10 === 0) console.log(`Progress ${iteration + 1}/100`);
  }
} finally {
  await browser.close();
}

const summary = {};
for (const metric of ['paintedMs', 'readyMs', 'ttfbMs', 'fcpMs', 'loadMs', 'lcpMs']) {
  const sorted = samples
    .map((sample) => sample[metric])
    .filter((value) => typeof value === 'number')
    .sort((a, b) => a - b);
  summary[metric] = Object.fromEntries(
    [50, 95, 99].map((percentile) => [
      `p${percentile}`,
      Math.round(sorted[Math.ceil((percentile / 100) * sorted.length) - 1] * 10) / 10,
    ]),
  );
}
const report = {
  startedAt,
  date: new Date().toISOString(),
  sourceCommit,
  deploymentVersion: process.argv[4] ?? null,
  runtime: { platform: 'Cloudflare Workers', vinext: vinextVersion },
  url,
  browser: `Edge ${version} headless`,
  viewport: '1440x1000',
  mode: 'production, real Supabase, anonymous, fresh browser context per navigation; 3 excluded warmups; sequential; no throttling; server public-catalog cache enabled',
  completion:
    'book cards present AND first-contentful-paint observed, followed by two animation frames; baseline cards always appeared after FCP',
  percentileMethod: 'nearest rank',
  samples: samples.length,
  failures,
  summary,
  raw: samples,
};
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, raw: undefined }, null, 2));
