/**
 * Real-browser smoke test for the core learner workflow.
 * Run with the Vite server on http://127.0.0.1:5173:
 *   npm run test:browser
 * Set BASE_URL or CHROMIUM_PATH to override the defaults.
 * Screenshots and the downloaded test PDF are written to ignored screenshots/.
 */
import assert from 'node:assert/strict';
import { mkdir, readFile, stat } from 'node:fs/promises';

if (!process.env.CHROMIUM_PATH) process.env.AWS_EXECUTION_ENV ||= '22.x'; // Extract the npm package's Linux runtime libraries.
const [{ default: chromium }, { chromium: playwright }] = await Promise.all([
  import('@sparticuz/chromium'),
  import('playwright-core'),
]);

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5173';
await mkdir('screenshots', { recursive: true });
const executablePath = process.env.CHROMIUM_PATH || await chromium.executablePath();
const browser = await playwright.launch({
  executablePath,
  args: process.env.CHROMIUM_PATH ? ['--no-sandbox'] : chromium.args,
  headless: true,
});
const errors = [];
const watch = (page) => {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
};
const pageReadySelectors = {
  Laboratory: '.lab-page', Reports: '.reports-page', Experiments: '.experiments-page',
  'Periodic Table': '.periodic-page', 'Chemical Explorer': '.chemical-explorer-page', Calculators: '.calculator-workspace', Learn: '.learning-page',
};
const nav = async (page, name) => {
  await page.locator('.sidebar').getByRole('button', { name, exact: true }).click();
  await page.locator(pageReadySelectors[name]).waitFor({ state: 'visible' });
  await page.waitForTimeout(400); // Allow the page-enter transition to finish before screenshots.
};
const assertDialogInViewport = async (page, selector) => {
  const dialog = page.locator(selector);
  await dialog.waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  await page.waitForFunction((selector) => {
    const element = document.querySelector(selector);
    const backdrop = element?.parentElement;
    if (!element || !backdrop) return false;
    const running = [...element.getAnimations(), ...backdrop.getAnimations()].some((animation) => animation.playState === 'running');
    return !running && getComputedStyle(element).opacity === '1' && getComputedStyle(backdrop).opacity === '1';
  }, selector, { timeout: 8000 });
  const metrics = await dialog.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const backdrop = element.parentElement?.getBoundingClientRect();
    return {
      top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left,
      backdropTop: backdrop?.top, backdropLeft: backdrop?.left,
      backdropWidth: backdrop?.width, backdropHeight: backdrop?.height,
      width: window.innerWidth, height: window.innerHeight,
      opacity: getComputedStyle(element).opacity,
      backdropOpacity: getComputedStyle(element.parentElement).opacity,
      backdropCount: document.querySelectorAll('.modal-backdrop').length,
      dialogCount: document.querySelectorAll('[role="dialog"]').length,
      runningAnimations: [...element.getAnimations(), ...(element.parentElement?.getAnimations() ?? [])].filter((animation) => animation.playState === 'running').length,
    };
  });
  assert.ok(metrics.top >= -1 && metrics.left >= -1 && metrics.bottom <= metrics.height + 1 && metrics.right <= metrics.width + 1,
    `${selector} is outside the viewport: ${JSON.stringify(metrics)}`);
  assert.ok(Math.abs(metrics.backdropTop) < 1 && Math.abs(metrics.backdropLeft) < 1 &&
    Math.abs(metrics.backdropWidth - metrics.width) < 1 && Math.abs(metrics.backdropHeight - metrics.height) < 1,
  `${selector} backdrop is not fixed to the viewport: ${JSON.stringify(metrics)}`);
  assert.equal(metrics.opacity, '1', `${selector} has unexpected dialog opacity`);
  assert.equal(metrics.backdropOpacity, '1', `${selector} has unexpected backdrop opacity`);
  assert.equal(metrics.backdropCount, 1, `${selector} has stacked backdrops`);
  assert.equal(metrics.dialogCount, 1, `${selector} has stacked dialogs`);
  assert.equal(metrics.runningAnimations, 0, `${selector} has an unfinished entrance animation`);
};
const addChemical = async (page, name, amount, concentration) => {
  const trigger = page.locator('.chemical-item').filter({ hasText: name });
  await trigger.click();
  await assertDialogInViewport(page, '.chemical-modal');
  const inputs = page.locator('.chemical-modal .input-with-unit input');
  await inputs.nth(0).fill(String(amount));
  if (concentration !== undefined) await inputs.nth(1).fill(String(concentration));
  await page.getByRole('button', { name: 'Add to vessel', exact: true }).click();
  await page.locator('.chemical-modal').waitFor({ state: 'detached' });
  assert.ok(await trigger.evaluate((element) => element === document.activeElement), `Focus was not restored to ${name}`);
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  watch(page);
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  assert.equal(await page.title(), 'Lumen — Virtual Science Lab');
  assert.match(await page.locator('h1').first().innerText(), /Chemistry Laboratory/);
  await page.evaluate(() => document.fonts.ready);
  for (const family of ['Lumen Science Math', 'Lumen Science Text']) {
    assert.ok(await page.evaluate((name) => [...document.fonts].some((font) => font.family === name && font.status === 'loaded'), family), `${family} did not load`);
  }
  const formulaOverlaps = await page.locator('.chemical-item').evaluateAll((items) => items.flatMap((item) => {
    const tile = item.querySelector('.chemical-mini-tile');
    const copy = item.querySelector('.chemical-item-copy');
    if (!tile || !copy) return [];
    const range = document.createRange(); range.selectNodeContents(tile);
    return range.getBoundingClientRect().right > copy.getBoundingClientRect().left + 1 ? [tile.textContent] : [];
  }));
  assert.deepEqual(formulaOverlaps, [], `Formula text overlaps chemical names: ${formulaOverlaps.join(', ')}`);
  await page.screenshot({ path: 'screenshots/lab-desktop.png', fullPage: true });

  // Build the experiment through the UI rather than relying on starter state.
  await page.getByRole('button', { name: 'Reset bench', exact: true }).click();
  assert.equal(await page.locator('.reagent-chip').count(), 0);
  await page.getByRole('textbox', { name: 'Experiment title', exact: true }).fill('Neutralization: acid meets base');
  await addChemical(page, 'Hydrochloric acid', 50, 0.5);
  await addChemical(page, 'Sodium hydroxide', 50, 0.5);
  await page.locator('.run-button').click();
  await page.waitForFunction(() => document.querySelector('.analysis-panel')?.textContent?.includes('Acid–base neutralization'));
  const analysis = await page.locator('.analysis-panel').innerText();
  assert.match(analysis, /7\.00/);
  assert.match(analysis, /0\.0250\s*mol/);
  assert.match(analysis, /HCl\(aq\)\s*\+\s*NaOH\(aq\)/);
  const limitingText = await page.locator('.metric-card').filter({ hasText: 'Limiting reagent' }).innerText();
  assert.match(limitingText, /HCl\s*\+\s*NaOH/);
  assert.match(limitingText, /exact stoichiometric ratio/i);

  await page.getByRole('button', { name: 'Save experiment', exact: true }).click();
  await nav(page, 'Reports');
  assert.equal(await page.locator('.saved-report-card').count(), 1);
  await page.getByRole('button', { name: 'View report', exact: true }).click();
  await assertDialogInViewport(page, '.report-modal');
  const report = await page.locator('.report-document').innerText();
  assert.match(report, /Neutralization: acid meets base/);
  assert.match(report, /0\.025000 mol/);
  assert.match(report, /HCl \+ NaOH/);
  await page.emulateMedia({ media: 'print' });
  assert.ok(await page.locator('.report-document').isVisible());
  assert.ok(!(await page.locator('.app-main').isVisible()));
  await page.pdf({ path: 'screenshots/smoke-print-report.pdf', format: 'A4', printBackground: true });
  await page.screenshot({ path: 'screenshots/report-print-preview.png', fullPage: true });
  const printPdfBytes = await readFile('screenshots/smoke-print-report.pdf');
  assert.equal(printPdfBytes.subarray(0, 4).toString(), '%PDF');
  const printPageCount = (printPdfBytes.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
  assert.equal(printPageCount, 2, 'The short print report should have two content pages and no blank portal page');
  await page.emulateMedia({ media: 'screen' });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  const download = await downloadPromise;
  const pdfPath = 'screenshots/smoke-report.pdf';
  await download.saveAs(pdfPath);
  assert.ok((await stat(pdfPath)).size > 1000);
  const pdfBytes = await readFile(pdfPath);
  assert.equal(pdfBytes.subarray(0, 4).toString(), '%PDF');
  const directPageCount = (pdfBytes.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
  assert.equal(directPageCount, 1, 'A short neutralization report should not spill a few warnings onto page 2');
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.getByRole('button', { name: 'Open bench', exact: true }).click();
  assert.equal(await page.locator('.reagent-chip').count(), 2);

  // Search the library, launch a guided experiment, inspect its procedure, and run it.
  await nav(page, 'Experiments');
  assert.equal(await page.locator('.experiment-card').count(), 9);
  assert.match(await page.locator('.roadmap-chips').innerText(), /Organic bench reactions · planned/);
  await page.locator('.experiment-search input').fill('zinc');
  assert.equal(await page.locator('.experiment-card').count(), 1);
  await page.locator('.start-experiment-button').click();
  await page.waitForTimeout(400);
  assert.equal(await page.getByRole('textbox', { name: 'Experiment title', exact: true }).inputValue(), 'Zinc & hydrogen gas');
  assert.ok(await page.locator('.guide-strip').isVisible());
  await page.getByRole('button', { name: 'View procedure', exact: true }).click();
  await assertDialogInViewport(page, '.experiment-guide-modal');
  assert.ok(await page.locator('.procedure-steps > div').count() >= 3);
  assert.match(await page.locator('.procedure-steps h3').innerText(), /not a real-world handling protocol/i);
  // Focus must remain inside the dialog and return to its invoking control.
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')));
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  assert.equal(await page.evaluate(() => document.activeElement?.textContent?.includes('View procedure')), true);
  await page.locator('.run-button').click();
  await page.waitForFunction(() => document.querySelector('.equation-card')?.textContent?.includes('H₂'));
  assert.match(await page.locator('.analysis-panel').innerText(), /ideal gas estimate/);

  await nav(page, 'Periodic Table');
  assert.equal(await page.locator('.element-tile').count(), 118);
  await page.locator('.periodic-search input').fill('Oganesson');
  assert.equal(await page.locator('.periodic-match-count strong').innerText(), '1');
  await page.locator('.element-tile[title^="Oganesson"]').click();
  assert.equal(await page.locator('.element-detail-hero h2').innerText(), 'Oganesson');
  await page.getByRole('button', { name: 'Properties', exact: true }).click();
  assert.match(await page.locator('.element-detail-content').innerText(), /Electron affinity/);
  await page.screenshot({ path: 'screenshots/periodic-desktop.png', fullPage: true });

  await nav(page, 'Calculators');
  assert.match(await page.locator('.calculator-result').innerText(), /g\/mol/);
  await page.locator('.calculator-nav').getByRole('button', { name: /pH & pOH/ }).click();
  await page.getByRole('button', { name: 'Calculate pH & pOH', exact: true }).click();
  assert.match(await page.locator('.calculator-result').innerText(), /2\.0000/);

  await nav(page, 'Learn');
  await page.locator('.learning-tabs').getByRole('button', { name: 'Lesson library', exact: true }).click();
  assert.equal(await page.locator('.lesson-card').count(), 7);
  await page.locator('.lesson-card').first().click();
  await assertDialogInViewport(page, '.lesson-modal');
  await page.locator('.quiz-options button').nth(1).click();
  assert.match(await page.locator('.quiz-feedback').innerText(), /Correct!/);
  await page.getByRole('button', { name: 'Mark lesson complete', exact: true }).click();
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.locator('.learning-tabs').getByRole('button', { name: 'My progress', exact: true }).click();
  assert.match(await page.locator('.progress-dashboard').innerText(), /1\/7/);
  assert.match(await page.locator('.progress-dashboard').innerText(), /100%/);

  // Organic foundations: enter the explorer from a lesson, then reveal notes only after answering.
  await page.locator('.learning-tabs').getByRole('button', { name: 'Learning path', exact: true }).click();
  const organicModule = page.locator('.path-module').filter({ hasText: 'Organic chemistry foundations' });
  assert.doesNotMatch(await organicModule.innerText(), /Planned module/);
  const hydrocarbonsTrigger = organicModule.getByRole('button', { name: /Hydrocarbons & carbon bonding/ });
  await hydrocarbonsTrigger.click();
  await assertDialogInViewport(page, '.lesson-modal');
  assert.match(await page.locator('.lesson-modal').innerText(), /Carbon commonly forms four covalent bonds/);
  await page.getByRole('button', { name: 'Open structure explorer', exact: true }).click();
  await assertDialogInViewport(page, '.organic-explorer-modal');
  assert.equal(await page.locator('.organic-compound-list > button').count(), 8);
  await page.locator('.organic-compound-list > button').filter({ hasText: 'Ethanoic acid' }).click();
  assert.equal(await page.locator('.organic-compound-badges > span').count(), 1, 'The answer group must be hidden before the self-check');
  assert.match(await page.locator('.organic-compound-badges').innerText(), /answer hidden/);
  assert.doesNotMatch(await page.locator('.organic-compound-detail').innerText(), /Carboxylic acid|Why it matters|carbonyl and a hydroxyl/);
  assert.match(await page.locator('.organic-compound-detail').innerText(), /Inspect the structure/);
  await page.locator('.organic-quiz-options button').filter({ hasText: 'Carboxyl (–COOH)' }).click();
  assert.match(await page.locator('.organic-practice .quiz-feedback').innerText(), /Correct!/);
  assert.match(await page.locator('.organic-practice .quiz-feedback').innerText(), /carbonyl and a hydroxyl/);
  assert.equal(await page.locator('.organic-compound-badges > span').count(), 2);
  assert.ok(await page.evaluate(() => document.activeElement === document.querySelector('.organic-practice .quiz-feedback')), 'Focus must move to the explanation when the focused answer becomes disabled');
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]')), 'Tab from the explanation must remain inside the dialog');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('lumen.progress.v1') || '{}').quizScores?.['organic-ethanoic-acid'] === 100);
  await assertDialogInViewport(page, '.organic-explorer-modal');
  const organicStableA = await page.locator('.organic-explorer-modal').screenshot();
  await page.waitForTimeout(350);
  const organicStableB = await page.locator('.organic-explorer-modal').screenshot();
  assert.equal(organicStableA.equals(organicStableB), true, 'Organic dialog faded or changed while idle after answering');
  await page.screenshot({ path: 'screenshots/organic-explorer-desktop.png' });
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.locator('.organic-explorer-modal').waitFor({ state: 'detached' });
  assert.ok(await hydrocarbonsTrigger.evaluate((element) => element === document.activeElement), 'Focus was not restored after lesson-to-explorer navigation');

  const functionalGroupsTrigger = organicModule.getByRole('button', { name: /Functional groups & organic acids/ });
  await functionalGroupsTrigger.click();
  await assertDialogInViewport(page, '.lesson-modal');
  await page.locator('.lesson-quiz .quiz-options button').nth(2).click();
  assert.match(await page.locator('.lesson-quiz .quiz-feedback').innerText(), /Correct!/);
  await page.getByRole('button', { name: 'Try related experiment', exact: true }).click();
  await page.locator('.lab-page').waitFor({ state: 'visible' });
  assert.equal(await page.getByRole('textbox', { name: 'Experiment title', exact: true }).inputValue(), 'Indicators & acetate buffer');
  assert.ok(await page.locator('.guide-strip').isVisible());

  await nav(page, 'Learn');
  await page.locator('.language-switch-large').getByRole('button', { name: 'বাংলা', exact: true }).click();
  assert.equal(await page.locator('html').getAttribute('lang'), 'bn');
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() => [...document.fonts].some((font) => font.family === 'Noto Sans Bengali Variable' && font.status === 'loaded')), 'Bangla font did not load');
  const organicModuleBn = page.locator('.path-module').filter({ hasText: 'জৈব রসায়নের ভিত্তি' });
  assert.match(await organicModuleBn.innerText(), /ইন্টারঅ্যাকটিভ · ভিত্তি/);
  const explorerTriggerBn = organicModuleBn.getByRole('button', { name: 'জৈব গ্রুপ এক্সপ্লোরার খোলো', exact: true });
  await explorerTriggerBn.click();
  await assertDialogInViewport(page, '.organic-explorer-modal');
  await page.locator('.organic-compound-list > button').filter({ hasText: 'ইথানল' }).click();
  assert.equal(await page.locator('.organic-compound-detail > h3').innerText(), 'ইথানল');
  await page.locator('.organic-quiz-options button').filter({ hasText: 'হাইড্রোক্সিল' }).click();
  assert.match(await page.locator('.organic-practice .quiz-feedback').innerText(), /সঠিক!/);
  await page.screenshot({ path: 'screenshots/organic-explorer-bangla-desktop.png' });
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  assert.ok(await explorerTriggerBn.evaluate((element) => element === document.activeElement), 'Bangla explorer focus was not restored');
  await page.locator('.language-switch-large').getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('button', { name: 'Toggle color theme', exact: true }).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await page.screenshot({ path: 'screenshots/learning-dark-desktop.png', fullPage: true });

  // A known hazardous incompatibility must be blocked without invented products.
  await nav(page, 'Laboratory');
  await page.getByRole('button', { name: 'Reset bench', exact: true }).click();
  await addChemical(page, 'Sodium hypochlorite', 10, 0.5);
  await addChemical(page, 'Hydrochloric acid', 50, 0.5);
  await page.locator('.run-button').click();
  await page.locator('.blocked-result').waitFor();
  assert.match(await page.locator('.blocked-result').innerText(), /no products generated/i);
  assert.equal(await page.locator('.product-item').count(), 0);

  const mobile = await browser.newPage({
    viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  });
  watch(mobile);
  const mobileNav = async (name, selector) => {
    await mobile.locator('.mobile-nav').getByRole('button', { name, exact: true }).tap();
    await mobile.locator(selector).waitFor({ state: 'visible' });
    await mobile.waitForTimeout(400);
  };
  await mobile.goto(baseURL, { waitUntil: 'networkidle' });
  assert.ok(await mobile.locator('.mobile-nav').isVisible());
  const labOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(labOverflow <= 1, `Mobile lab overflows horizontally by ${labOverflow}px`);
  await mobile.screenshot({ path: 'screenshots/lab-mobile.png', fullPage: true });

  // Regression: transformed page ancestors must not push fixed dialogs off-screen.
  const waterTrigger = mobile.locator('.chemical-item').filter({ hasText: 'Water' });
  await waterTrigger.tap();
  await assertDialogInViewport(mobile, '.chemical-modal');
  await mobile.screenshot({ path: 'screenshots/chemical-modal-mobile.png' });
  await mobile.getByRole('button', { name: 'Close dialog', exact: true }).tap();
  assert.ok(await waterTrigger.evaluate((element) => element === document.activeElement), 'Android focus was not restored after chemical dialog');
  await mobile.locator('.button-report').tap();
  await assertDialogInViewport(mobile, '.report-modal');
  const reportWidths = await mobile.locator('.report-materials').evaluate((element) => ({ client: element.clientWidth, scroll: element.scrollWidth }));
  assert.ok(reportWidths.scroll <= reportWidths.client + 1, `Mobile report table overflows: ${JSON.stringify(reportWidths)}`);
  await mobile.screenshot({ path: 'screenshots/report-mobile.png' });
  await mobile.getByRole('button', { name: 'Close dialog', exact: true }).tap();

  await mobileNav('Elements', '.periodic-page');
  assert.equal(await mobile.locator('.element-tile').count(), 118);
  const periodicOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(periodicOverflow <= 1, `Mobile periodic page overflows horizontally by ${periodicOverflow}px`);
  await mobile.locator('.element-tile[title^="Oganesson"]').tap();
  assert.match(await mobile.locator('.element-mass').innerText(), /isotope\/mass-number reference · not a standard atomic weight/i);
  await mobile.getByRole('button', { name: 'Properties', exact: true }).tap();
  assert.match(await mobile.locator('.property-caveat').innerText(), /theoretical predictions/i);
  await mobile.screenshot({ path: 'screenshots/periodic-mobile.png', fullPage: true });

  await mobileNav('Chem', '.chemical-explorer-page');
  assert.equal(await mobile.locator('.chemical-explorer-list > button').count(), 25);
  const explorerOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(explorerOverflow <= 1, `Mobile Chemical Explorer overflows horizontally by ${explorerOverflow}px`);
  await mobile.locator('input[aria-label="Search chemicals"]').fill('ethanoic');
  await mobile.waitForFunction(() => document.querySelector('.chemical-detail-hero h2')?.textContent === 'Acetic acid');
  await mobile.screenshot({ path: 'screenshots/chemical-explorer-mobile.png', fullPage: true });

  await mobileNav('Calculate', '.calculator-workspace');
  assert.match(await mobile.locator('.calculator-result').innerText(), /isotope references/i);
  const calculatorOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(calculatorOverflow <= 1, `Mobile calculator overflows horizontally by ${calculatorOverflow}px`);
  await mobile.screenshot({ path: 'screenshots/calculator-mobile.png', fullPage: true });

  await mobileNav('Tests', '.experiments-page');
  await mobile.locator('.experiment-search input').fill('zinc');
  await mobile.locator('.start-experiment-button').tap();
  await mobile.locator('.guide-strip').waitFor({ state: 'visible' });
  await mobile.getByRole('button', { name: 'View procedure', exact: true }).tap();
  await assertDialogInViewport(mobile, '.experiment-guide-modal');
  await mobile.screenshot({ path: 'screenshots/procedure-mobile.png' });
  await mobile.getByRole('button', { name: 'Close dialog', exact: true }).tap();

  await mobileNav('Reports', '.reports-page');
  await mobileNav('Learn', '.learning-page');
  await mobile.locator('.learning-tabs').getByRole('button', { name: 'Lesson library', exact: true }).tap();
  assert.equal(await mobile.locator('.lesson-card').count(), 7);
  await mobile.locator('.lesson-card').first().tap();
  await assertDialogInViewport(mobile, '.lesson-modal');
  await mobile.getByRole('button', { name: 'Close dialog', exact: true }).tap();
  await mobile.locator('.learning-tabs').getByRole('button', { name: 'Learning path', exact: true }).tap();
  const mobileOrganicModule = mobile.locator('.path-module').filter({ hasText: 'Organic chemistry foundations' });
  const mobileExplorerTrigger = mobileOrganicModule.getByRole('button', { name: 'Open functional-group explorer', exact: true });
  await mobileExplorerTrigger.scrollIntoViewIfNeeded();
  await mobileExplorerTrigger.tap();
  await assertDialogInViewport(mobile, '.organic-explorer-modal');
  assert.equal(await mobile.locator('.organic-compound-list > button').count(), 8);
  const organicWidths = await mobile.locator('.organic-explorer-modal').evaluate((element) => {
    const body = element.querySelector('.modal-body');
    const layout = element.querySelector('.organic-explorer-layout');
    return {
      bodyClient: body?.clientWidth, bodyScroll: body?.scrollWidth,
      layoutClient: layout?.clientWidth, layoutScroll: layout?.scrollWidth,
    };
  });
  assert.ok(organicWidths.bodyScroll <= organicWidths.bodyClient + 1 && organicWidths.layoutScroll <= organicWidths.layoutClient + 1,
    `Mobile organic explorer overflows horizontally: ${JSON.stringify(organicWidths)}`);
  await mobile.screenshot({ path: 'screenshots/organic-explorer-mobile.png' });
  await mobile.locator('.organic-compound-list > button').filter({ hasText: 'Ethanoic acid' }).tap();
  assert.equal(await mobile.locator('.organic-compound-badges > span').count(), 1);
  assert.match(await mobile.locator('.organic-compound-badges').innerText(), /answer hidden/);
  assert.doesNotMatch(await mobile.locator('.organic-compound-detail').innerText(), /Carboxylic acid|Why it matters|carbonyl and a hydroxyl/);
  await mobile.locator('.organic-quiz-options button').filter({ hasText: 'Carboxyl (–COOH)' }).tap();
  assert.match(await mobile.locator('.organic-practice .quiz-feedback').innerText(), /Correct!/);
  await mobile.screenshot({ path: 'screenshots/organic-explorer-mobile-answer.png' });
  await mobile.getByRole('button', { name: 'Close dialog', exact: true }).tap();
  assert.ok(await mobileExplorerTrigger.evaluate((element) => element === document.activeElement), 'Android organic explorer focus was not restored');
  const learningOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(learningOverflow <= 1, `Mobile learning page overflows horizontally by ${learningOverflow}px`);

  // Isolated blueprint feature regressions; separate storage keeps the original report fixtures stable.
  const featurePage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  watch(featurePage);
  await featurePage.goto(baseURL, { waitUntil: 'networkidle' });
  await nav(featurePage, 'Chemical Explorer');
  await featurePage.locator('input[aria-label="Search chemicals"]').fill('ethanoic');
  await featurePage.waitForFunction(() => document.querySelector('.chemical-detail-hero h2')?.textContent === 'Acetic acid');
  assert.equal(await featurePage.locator('.chemical-explorer-list > button').count(), 1);
  await featurePage.getByRole('tab', { name: 'Reactions & experiments', exact: true }).click();
  assert.ok(await featurePage.locator('.explorer-reaction-list > article').count() > 0);
  assert.ok(await featurePage.locator('.explorer-experiment-list > button').count() > 0);
  await featurePage.getByRole('tab', { name: 'Overview', exact: true }).click();
  await featurePage.getByRole('button', { name: 'Add to lab', exact: true }).click();
  await featurePage.locator('.lab-page').waitFor();
  assert.equal(await featurePage.locator('.reagent-chip').filter({ hasText: 'CH₃COOH' }).count(), 1);
  await featurePage.reload({ waitUntil: 'networkidle' });

  const initialReagentCount = await featurePage.locator('.reagent-chip').count();
  await featurePage.locator('#workspace-tab-molecules').click();
  await featurePage.locator('.molecular-view').waitFor();
  assert.equal(await featurePage.locator('#lab-workspace').getAttribute('data-workspace-view'), 'molecules');
  await featurePage.locator('#workspace-tab-analysis').click();
  await featurePage.locator('.equation-card').waitFor();
  await featurePage.locator('#workspace-tab-laboratory').click();
  assert.equal(await featurePage.locator('.reagent-chip').count(), initialReagentCount);
  assert.match(await featurePage.locator('.stage-footer').innerText(), /7\.00/);

  await nav(featurePage, 'Experiments');
  await featurePage.getByRole('button', { name: 'Challenge mode', exact: true }).click();
  await featurePage.locator('.start-experiment-button').first().click();
  await featurePage.locator('.experiment-guide-modal').waitFor();
  assert.match(await featurePage.locator('.experiment-guide-modal .modal-header').innerText(), /Concept challenge/);
  await featurePage.locator('.guide-quiz .quiz-options button').first().click();
  assert.match(await featurePage.locator('.guide-quiz .quiz-feedback').innerText(), /Correct/);
  await featurePage.getByRole('button', { name: 'Practice in laboratory', exact: true }).click();
  await featurePage.locator('.lab-page').waitFor();
  await nav(featurePage, 'Experiments');
  await featurePage.getByRole('button', { name: 'Free exploration', exact: true }).click();
  await featurePage.locator('.lab-page').waitFor();
  assert.match(await featurePage.locator('.toast').innerText(), /Free exploration opened/);
  await featurePage.reload({ waitUntil: 'networkidle' });

  const vesselSummaries = featurePage.locator('.transfer-vessel-summary');
  await featurePage.locator('.transfer-controls input[type="number"]').fill('20');
  await featurePage.getByRole('button', { name: 'Transfer to receiving vessel', exact: true }).click();
  await featurePage.waitForFunction(() => document.querySelectorAll('.transfer-vessel-summary')[1]?.textContent?.includes('20.0 / 250 mL'));
  assert.match(await vesselSummaries.nth(0).innerText(), /80\.0 \/ 250 mL/);
  assert.match(await vesselSummaries.nth(0).innerText(), /No current result/);
  assert.match(await vesselSummaries.nth(1).innerText(), /HCl · 10\.00 mL/);
  assert.match(await vesselSummaries.nth(1).innerText(), /NaOH · 10\.00 mL/);
  await featurePage.locator('.transfer-controls input[type="number"]').fill('1000');
  await featurePage.getByRole('button', { name: 'Transfer to receiving vessel', exact: true }).click();
  assert.match(await featurePage.locator('.toast').innerText(), /exceeds the 80\.00 mL source volume/);
  assert.match(await vesselSummaries.nth(0).innerText(), /80\.0 \/ 250 mL/);
  await featurePage.getByRole('button', { name: 'Swap vessel contents', exact: true }).click();
  assert.match(await vesselSummaries.nth(0).innerText(), /20\.0 \/ 250 mL/);
  assert.match(await vesselSummaries.nth(1).innerText(), /80\.0 \/ 250 mL/);
  await featurePage.locator('.section-actions').getByRole('button', { name: 'Save experiment', exact: true }).click();
  await nav(featurePage, 'Reports');
  await featurePage.waitForFunction(() => document.querySelector('.report-stats')?.textContent?.includes('IndexedDB + cache'));
  assert.equal(await featurePage.locator('.saved-report-card').count(), 1);
  assert.match(await featurePage.locator('.saved-report-card').innerText(), /2 vessels/);
  const firstSavedId = await featurePage.evaluate(() => JSON.parse(localStorage.getItem('lumen.saved.v1'))[0].id);
  await featurePage.getByRole('button', { name: /Duplicate Neutralization/ }).click();
  await featurePage.waitForFunction(() => document.querySelectorAll('.saved-report-card').length === 2);
  const duplicatedRecords = await featurePage.evaluate(() => JSON.parse(localStorage.getItem('lumen.saved.v1')));
  assert.notEqual(duplicatedRecords[0].id, firstSavedId);
  assert.notEqual(duplicatedRecords[0].reagents[0].uid, duplicatedRecords[1].reagents[0].uid);
  assert.equal(duplicatedRecords[0].secondaryVessel.reagents.length, 2);
  const idbRecords = await featurePage.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('lumen-virtual-science-lab', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const get = database.transaction('saved-experiments', 'readonly').objectStore('saved-experiments').getAll();
      get.onsuccess = () => { resolve(get.result); database.close(); };
      get.onerror = () => reject(get.error);
    };
  }));
  assert.equal(idbRecords.length, 2);
  await featurePage.locator('.saved-report-card').filter({ hasText: '(copy)' }).getByRole('button', { name: 'View report', exact: true }).click();
  await assertDialogInViewport(featurePage, '.report-modal');
  assert.match(await featurePage.locator('.report-secondary-vessel').innerText(), /Secondary vessel record/);
  assert.match(await featurePage.locator('.report-secondary-vessel').innerText(), /Initial temperature: 25 °C/);
  const secondaryDownloadPromise = featurePage.waitForEvent('download');
  await featurePage.getByRole('button', { name: 'Download PDF', exact: true }).click();
  const secondaryDownload = await secondaryDownloadPromise;
  await secondaryDownload.saveAs('screenshots/smoke-two-vessel-report.pdf');
  const secondaryPdf = await readFile('screenshots/smoke-two-vessel-report.pdf');
  assert.equal(secondaryPdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(secondaryPdf.length > 1000);
  await featurePage.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await featurePage.locator('.saved-report-card').filter({ hasText: '(copy)' }).getByRole('button', { name: 'Open bench', exact: true }).click();
  await featurePage.locator('.lab-page').waitFor();
  assert.match(await featurePage.locator('.transfer-vessel-summary').nth(0).innerText(), /20\.0 \/ 250 mL/);
  assert.match(await featurePage.locator('.transfer-vessel-summary').nth(1).innerText(), /80\.0 \/ 250 mL/);
  await featurePage.reload({ waitUntil: 'networkidle' });
  await nav(featurePage, 'Reports');
  assert.equal(await featurePage.locator('.saved-report-card').count(), 2);
  await nav(featurePage, 'Laboratory');
  await featurePage.setViewportSize({ width: 360, height: 800 });
  const transferWidths = await featurePage.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth }));
  assert.ok(transferWidths.page <= transferWidths.viewport + 1, `Transfer panel overflows: ${JSON.stringify(transferWidths)}`);
  await featurePage.screenshot({ path: 'screenshots/two-vessel-mobile.png', fullPage: true });

  const fallbackPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  watch(fallbackPage);
  await fallbackPage.addInitScript(() => Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }));
  await fallbackPage.goto(baseURL, { waitUntil: 'networkidle' });
  await fallbackPage.locator('.section-actions').getByRole('button', { name: 'Save experiment', exact: true }).click();
  await nav(fallbackPage, 'Reports');
  await fallbackPage.waitForFunction(() => document.querySelector('.report-stats')?.textContent?.includes('Local storage'));
  assert.equal(await fallbackPage.locator('.saved-report-card').count(), 1);
  await fallbackPage.reload({ waitUntil: 'networkidle' });
  await nav(fallbackPage, 'Reports');
  assert.equal(await fallbackPage.locator('.saved-report-card').count(), 1);

  // Trigger a genuine lazy-render failure, then verify recovery without a test-only application backdoor.
  const recoveryPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await recoveryPage.goto(baseURL, { waitUntil: 'networkidle' });
  await recoveryPage.locator('.section-actions').getByRole('button', { name: 'Save experiment', exact: true }).click();
  const savedBeforeFailure = await recoveryPage.evaluate(() => localStorage.getItem('lumen.saved.v1'));
  await recoveryPage.route('**/src/pages/ChemicalExplorerPage.tsx*', (route) => route.abort('failed'));
  await recoveryPage.locator('.sidebar').getByRole('button', { name: 'Chemical Explorer', exact: true }).click();
  await recoveryPage.locator('.fatal-error').waitFor();
  assert.match(await recoveryPage.locator('.fatal-error').innerText(), /Your saved experiments have not been deleted/);
  assert.equal(await recoveryPage.evaluate(() => localStorage.getItem('lumen.saved.v1')), savedBeforeFailure);
  await recoveryPage.unroute('**/src/pages/ChemicalExplorerPage.tsx*');
  await recoveryPage.getByRole('button', { name: 'Reload application', exact: true }).click();
  await recoveryPage.locator('.lab-page').waitFor();
  assert.equal(await recoveryPage.evaluate(() => localStorage.getItem('lumen.saved.v1')), savedBeforeFailure);
  await nav(recoveryPage, 'Reports');
  assert.equal(await recoveryPage.locator('.saved-report-card').count(), 1);

  assert.deepEqual(errors, [], `Browser errors:\n${errors.join('\n')}`);
  console.log('PASS: desktop/Android core workflows, Chemical Explorer, synchronized views, learning modes, two-vessel transfers, duplication, IndexedDB migration/fallback, secondary PDF reports, fonts, Bangla, and overflow checks.');
  console.log('Screenshots and smoke-report.pdf: screenshots/');
} catch (error) {
  console.error(error);
  if (errors.length) console.error('Browser errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
