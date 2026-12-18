/** Production Lighthouse audit. Start `npm run preview -- --port 4173` first. */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

if (!process.env.CHROMIUM_PATH) process.env.AWS_EXECUTION_ENV ||= '22.x';
const [{ default: chromium }, { default: lighthouse }, { launch }] = await Promise.all([
  import('@sparticuz/chromium'), import('lighthouse'), import('chrome-launcher'),
]);
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const label = process.env.PERFORMANCE_LABEL || 'current';
const outputDir = path.join('test-results', 'performance', label);
await mkdir(outputDir, { recursive: true });
const executablePath = process.env.CHROMIUM_PATH || await chromium.executablePath();
const safeChromiumArgs = chromium.args.filter((flag) => !['--disable-web-security', '--allow-running-insecure-content'].includes(flag));
const auditIds = [
  'first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time',
  'cumulative-layout-shift', 'speed-index', 'interactive', 'max-potential-fid',
  'total-byte-weight', 'mainthread-work-breakdown', 'bootup-time', 'network-requests', 'resource-summary',
];
const summaries = [];

for (const formFactor of ['mobile', 'desktop']) {
  const chrome = await launch({
    chromePath: executablePath,
    chromeFlags: process.env.CHROMIUM_PATH ? ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'] : [...safeChromiumArgs, '--disable-dev-shm-usage'],
  });
  try {
    const options = {
      port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance'],
      throttlingMethod: process.env.THROTTLING_METHOD || 'simulate',
      ...(formFactor === 'desktop' ? {
        formFactor: 'desktop',
        screenEmulation: { mobile: false, width: 1440, height: 1000, deviceScaleFactor: 1, disabled: false },
        throttling: { rttMs: 40, throughputKbps: 10 * 1024, cpuSlowdownMultiplier: 1 },
      } : {}),
    };
    const result = await lighthouse(baseURL, options);
    const rawPath = path.join(outputDir, `${formFactor}.lighthouse.json`);
    await writeFile(rawPath, result.report);
    const audits = Object.fromEntries(auditIds.map((id) => {
      const audit = result.lhr.audits[id];
      return [id, audit ? { score: audit.score, numericValue: audit.numericValue, numericUnit: audit.numericUnit, displayValue: audit.displayValue, details: audit.details } : null];
    }));
    const summary = {
      formFactor,
      score: result.lhr.categories.performance.score,
      userAgent: result.lhr.configSettings.userAgent,
      emulation: result.lhr.configSettings.emulatedFormFactor,
      throttling: result.lhr.configSettings.throttling,
      throttlingMethod: result.lhr.configSettings.throttlingMethod,
      screenEmulation: result.lhr.configSettings.screenEmulation,
      audits,
      rawReport: rawPath,
    };
    summaries.push(summary);
    console.log(`${formFactor}: score=${summary.score} FCP=${result.lhr.audits['first-contentful-paint'].displayValue} LCP=${result.lhr.audits['largest-contentful-paint'].displayValue} TBT=${result.lhr.audits['total-blocking-time'].displayValue} CLS=${result.lhr.audits['cumulative-layout-shift'].displayValue}`);
  } finally { await chrome.kill(); }
}
await writeFile(path.join(outputDir, 'summary.json'), JSON.stringify({ auditedAt: new Date().toISOString(), baseURL, label, note: 'Sandbox Chromium uses software rendering; simulated Lighthouse metrics are not physical-device measurements.', summaries }, null, 2));
console.log(`Reports: ${outputDir}`);
