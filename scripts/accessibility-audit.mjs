/** Local axe-core WCAG audit against the running Vite application. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

if (!process.env.CHROMIUM_PATH) process.env.AWS_EXECUTION_ENV ||= '22.x';
const require = createRequire(import.meta.url);
const axeSource = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');
const [{ default: chromium }, { chromium: playwright }] = await Promise.all([
  import('@sparticuz/chromium'), import('playwright-core'),
]);
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5173';
const browser = await playwright.launch({
  executablePath: process.env.CHROMIUM_PATH || await chromium.executablePath(),
  args: process.env.CHROMIUM_PATH ? ['--no-sandbox'] : chromium.args,
  headless: true,
});
const results = [];
await mkdir('test-results', { recursive: true });

const prepare = async (page) => {
  await page.addInitScript({ content: axeSource });
};
const audit = async (name, page) => {
  await page.waitForTimeout(350);
  const result = await page.evaluate(async () => {
    const report = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'] },
      resultTypes: ['violations', 'incomplete'],
    });
    const simplify = (items) => items.map((item) => ({
      id: item.id, impact: item.impact, help: item.help, description: item.description,
      nodes: item.nodes.map((node) => ({ target: node.target, html: node.html.slice(0, 300), failureSummary: node.failureSummary })),
    }));
    return { violations: simplify(report.violations), incomplete: simplify(report.incomplete) };
  });
  const entry = { name, url: page.url(), viewport: page.viewportSize(), violationCount: result.violations.reduce((sum, item) => sum + item.nodes.length, 0), ...result };
  results.push(entry);
  console.log(`${name}: ${entry.violationCount} violation nodes; ${result.incomplete.length} incomplete rule groups`);
  for (const violation of result.violations) console.log(`  ${violation.impact} ${violation.id}: ${violation.nodes.length} node(s)`);
};
const nav = async (page, name, selector) => {
  await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
  await page.locator(selector).waitFor();
};
const close = async (page) => {
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.locator('.modal-backdrop').waitFor({ state: 'detached' });
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await prepare(page);
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  await audit('laboratory-light-desktop', page);
  await page.getByRole('button', { name: 'Toggle color theme', exact: true }).click();
  await audit('laboratory-dark-desktop', page);
  await page.getByRole('button', { name: 'Toggle color theme', exact: true }).click();
  await page.getByRole('button', { name: '3D lab', exact: true }).click();
  await page.locator('.laboratory-3d canvas').waitFor({ timeout: 30000 });
  await audit('laboratory-3d-light-desktop', page);
  await page.locator('.three-controls select').selectOption('low');
  await audit('laboratory-3d-static-desktop', page);
  await page.getByRole('button', { name: 'Toggle color theme', exact: true }).click();
  await audit('laboratory-3d-dark-desktop', page);
  await page.getByRole('button', { name: 'Toggle color theme', exact: true }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.three-controls select').selectOption('high');
  await audit('laboratory-3d-reduced-motion-desktop', page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('button', { name: 'Hide 3D laboratory', exact: true }).click();
  await page.locator('.laboratory-3d').waitFor({ state: 'detached' });
  await page.locator('.chemical-item').first().click();
  await page.locator('.chemical-modal').waitFor();
  await audit('chemical-dialog-desktop', page);
  await close(page);

  await nav(page, 'Chemical Explorer', '.chemical-explorer-page');
  await audit('chemical-explorer-desktop', page);
  await nav(page, 'Experiments', '.experiments-page');
  await audit('experiments-desktop', page);
  await page.locator('.experiment-card-main').first().click();
  await page.locator('.experiment-guide-modal').waitFor();
  await audit('experiment-guide-dialog', page);
  await close(page);
  await nav(page, 'Periodic Table', '.periodic-page');
  await audit('periodic-table-desktop', page);
  await nav(page, 'Calculators', '.calculator-workspace');
  await audit('calculators-desktop', page);
  await nav(page, 'Learn', '.learning-page');
  await audit('learning-desktop', page);
  await page.locator('.learning-tabs').getByRole('button', { name: 'Lesson library', exact: true }).click();
  await page.locator('.lesson-card').first().click();
  await page.locator('.lesson-modal').waitFor();
  await audit('lesson-dialog', page);
  await close(page);
  await page.locator('.learning-tabs').getByRole('button', { name: 'Learning path', exact: true }).click();
  await page.locator('.path-module').filter({ hasText: 'Organic chemistry foundations' }).getByRole('button', { name: 'Open functional-group explorer', exact: true }).click();
  await page.locator('.organic-explorer-modal').waitFor();
  await page.locator('.organic-compound-list > button').filter({ hasText: 'Ethanoic acid' }).click();
  await audit('organic-before-answer', page);
  await page.locator('.organic-quiz-options button').filter({ hasText: 'Carboxyl (–COOH)' }).click();
  await audit('organic-after-answer', page);
  await close(page);

  await nav(page, 'Laboratory', '.lab-page');
  await page.locator('.section-actions').getByRole('button', { name: 'Save experiment', exact: true }).click();
  await nav(page, 'Reports', '.reports-page');
  await audit('reports-desktop', page);
  await page.getByRole('button', { name: 'View report', exact: true }).click();
  await page.locator('.report-modal').waitFor();
  await audit('report-dialog', page);
  await close(page);

  const mobile = await browser.newPage({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await prepare(mobile);
  await mobile.goto(baseURL, { waitUntil: 'networkidle' });
  await audit('laboratory-android-360', mobile);
  await mobile.locator('.mobile-nav').getByRole('button', { name: 'Chem', exact: true }).tap();
  await mobile.locator('.chemical-explorer-page').waitFor();
  await audit('chemical-explorer-android-360', mobile);
  await mobile.locator('.mobile-nav').getByRole('button', { name: 'Lab', exact: true }).tap();
  await mobile.locator('.lab-page').waitFor();
  await mobile.getByRole('button', { name: '3D lab', exact: true }).tap();
  await mobile.locator('.laboratory-3d canvas').waitFor({ timeout: 30000 });
  await audit('laboratory-3d-android-360', mobile);

  const tablet = await browser.newPage({ viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await prepare(tablet);
  await tablet.goto(baseURL, { waitUntil: 'networkidle' });
  await audit('laboratory-tablet-768', tablet);
  await tablet.getByRole('button', { name: '3D lab', exact: true }).tap();
  await tablet.locator('.laboratory-3d canvas').waitFor({ timeout: 30000 });
  await audit('laboratory-3d-tablet-768', tablet);

  const fallback = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await prepare(fallback);
  await fallback.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (String(type).includes('webgl')) return null;
      return original.call(this, type, ...args);
    };
  });
  await fallback.goto(baseURL, { waitUntil: 'networkidle' });
  await fallback.getByRole('button', { name: '3D lab', exact: true }).click();
  await fallback.locator('.three-error').waitFor();
  await audit('laboratory-3d-no-webgl-fallback', fallback);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await writeFile('test-results/accessibility-raw.json', JSON.stringify({ auditedAt: new Date().toISOString(), baseURL, results }, null, 2));
  await browser.close();
}

const groups = {};
let incompleteNodes = 0;
const stateSummaries = results.map((state) => {
  let stateIncomplete = 0;
  for (const rule of state.incomplete) for (const node of rule.nodes) {
    incompleteNodes += 1;
    stateIncomplete += 1;
    const summary = node.failureSummary || '';
    const reason = /partially obscured/i.test(summary) ? 'partially obscured'
      : /overlapped by another element/i.test(summary) ? 'overlapped element'
        : /pseudo element/i.test(summary) ? 'pseudo-element'
          : /background gradient/i.test(summary) ? 'gradient'
            : /too short/i.test(summary) ? 'too-short content'
              : /image node/i.test(summary) ? 'image node'
                : /non-text characters/i.test(summary) ? 'non-text content' : rule.id;
    const key = `${rule.id} · ${reason}`;
    groups[key] = (groups[key] || 0) + 1;
  }
  return { name: state.name, violationNodes: state.violationCount, incompleteNodes: stateIncomplete };
});
await writeFile('test-results/accessibility-summary.json', JSON.stringify({
  auditedAt: new Date().toISOString(), states: results.length,
  violationNodes: results.reduce((sum, result) => sum + result.violationCount, 0), incompleteNodes,
  groups, stateSummaries,
  note: 'Zero violations applies only to executed axe rules in these states. Incomplete nodes require the separate targeted contrast review and manual inspection; this is not a full WCAG conformance certification.',
}, null, 2));

const violationNodes = results.reduce((sum, result) => sum + result.violationCount, 0);
console.log(`TOTAL: ${violationNodes} violation nodes across ${results.length} states; ${incompleteNodes} incomplete nodes. Raw report: test-results/accessibility-raw.json`);
if (violationNodes) process.exitCode = 1;
