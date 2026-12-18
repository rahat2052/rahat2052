/** Real-WebGL opt-in 3D, fallback, responsive, and reduced-motion checks. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

if (!process.env.CHROMIUM_PATH) process.env.AWS_EXECUTION_ENV ||= '22.x';
const [{ default: chromium }, { chromium: playwright }] = await Promise.all([
  import('@sparticuz/chromium'), import('playwright-core'),
]);
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5173';
await mkdir('screenshots', { recursive: true });
const browser = await playwright.launch({
  executablePath: process.env.CHROMIUM_PATH || await chromium.executablePath(),
  args: process.env.CHROMIUM_PATH ? ['--no-sandbox'] : chromium.args,
  headless: true,
});
const errors = [];
const watch = (page) => {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
};
const open3D = async (page, touch = false) => {
  const toggle = page.getByRole('button', { name: '3D lab', exact: true });
  if (touch) await toggle.tap(); else await toggle.click();
  await page.locator('.laboratory-3d canvas').waitFor({ timeout: 30000 });
  await page.waitForTimeout(250);
};
const runQuick = async (page, title, formula, touch = false) => {
  const card = page.locator('.quick-experiment-card').filter({ hasText: title });
  if (touch) await card.tap(); else await card.click();
  if (touch) await page.locator('.run-button').tap(); else await page.locator('.run-button').click();
  await page.waitForFunction((expected) => document.querySelector('.equation-card')?.textContent?.includes(expected), formula, { timeout: 15000 });
  await page.waitForTimeout(300);
};
const canvas = (page) => page.locator('.laboratory-3d canvas');
const capturePanel = (page, name) => page.locator('.laboratory-3d').screenshot({ path: `screenshots/${name}.png` });
const assertKeyboardRotate = async (page) => {
  await page.getByRole('button', { name: 'Hide 3D laboratory', exact: true }).focus();
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Rotate left');
  await page.waitForFunction(() => {
    const rect = document.activeElement?.getBoundingClientRect();
    const header = document.querySelector('.topbar')?.getBoundingClientRect();
    const navigation = document.querySelector('.mobile-nav');
    const navRect = navigation && getComputedStyle(navigation).display !== 'none' ? navigation.getBoundingClientRect() : null;
    return rect && header && rect.top >= header.bottom - 1 && rect.bottom <= (navRect?.top ?? innerHeight) + 1;
  }, null, { timeout: 5000 });
  await page.waitForFunction(() => {
    const element = document.activeElement;
    if (!element?.matches(':focus-visible')) return false;
    const style = getComputedStyle(element);
    return style.outlineStyle === 'solid' && style.outlineWidth === '2px' && !element.getAnimations().some((animation) => animation.transitionProperty?.startsWith('outline'));
  }, null, { timeout: 5000 });
  const outline = await page.evaluate(() => ({ style: getComputedStyle(document.activeElement).outlineStyle, width: getComputedStyle(document.activeElement).outlineWidth }));
  assert.equal(outline.style, 'solid');
  assert.equal(outline.width, '2px');
  const before = await canvas(page).screenshot();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  assert.equal(before.equals(await canvas(page).screenshot()), false, 'Keyboard Enter did not rotate the scene');
};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  watch(page);
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  assert.equal(requests.some((url) => /Laboratory3D|three/i.test(url)), false, 'Three.js loaded before opt-in');
  assert.equal(await page.locator('.vessel-stage').isVisible(), true);
  await open3D(page);
  assert.equal(await page.locator('.vessel-stage').isVisible(), true, 'The 2D bench must remain mounted');
  assert.equal(await page.locator('.laboratory-3d canvas').count(), 1);
  const readyMeasure = await page.evaluate(() => performance.getEntriesByName('lumen-3d-load', 'measure')[0]?.duration ?? null);
  assert.ok(readyMeasure != null && readyMeasure >= 0, 'Missing lazy 3D ready measure');

  await page.locator('.three-controls select').selectOption('low');
  await page.waitForTimeout(350);
  const staticA = await canvas(page).screenshot();
  await page.waitForTimeout(300);
  const staticB = await canvas(page).screenshot();
  assert.equal(staticA.equals(staticB), true, 'Low/static mode rendered without an input change');
  await page.getByRole('button', { name: 'Rotate right', exact: true }).click();
  await page.waitForTimeout(180);
  assert.equal(staticB.equals(await canvas(page).screenshot()), false, 'Rotate did not update the static scene');
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();

  await runQuick(page, 'Zinc & hydrogen gas', 'H₂');
  assert.equal(await page.locator('.laboratory-3d').getAttribute('data-gas'), 'true');
  assert.match(await page.locator('.three-stage').getAttribute('aria-label'), /Gas formation is represented by bubbles/);
  await capturePanel(page, 'laboratory-3d-gas-light');
  await page.locator('.three-controls select').selectOption('high');
  await page.waitForTimeout(300);
  const animatedA = await canvas(page).screenshot();
  await page.waitForTimeout(350);
  const animatedB = await canvas(page).screenshot();
  assert.equal(animatedA.equals(animatedB), false, 'High-quality gas scene did not animate');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.laboratory-3d').getAttribute('data-animated'), 'false');
  const reducedA = await canvas(page).screenshot();
  await page.waitForTimeout(350);
  const reducedB = await canvas(page).screenshot();
  assert.equal(reducedA.equals(reducedB), true, 'Reduced-motion gas scene animated');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.three-controls select').selectOption('low');
  await page.getByRole('button', { name: 'Toggle color theme', exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.laboratory-3d canvas').count(), 1, 'Theme change leaked a canvas');
  await capturePanel(page, 'laboratory-3d-gas-dark');

  await runQuick(page, 'Silver chloride precipitation', 'AgCl');
  assert.equal(await page.locator('.laboratory-3d').getAttribute('data-precipitate'), 'true');
  assert.equal(await page.locator('.laboratory-3d').getAttribute('data-gas'), 'false');
  assert.match(await page.locator('.three-stage').getAttribute('aria-label'), /Precipitate formation is represented by settled particles/);
  await capturePanel(page, 'laboratory-3d-precipitate-dark');
  await page.getByRole('button', { name: 'Toggle color theme', exact: true }).click();
  await page.waitForTimeout(300);
  await capturePanel(page, 'laboratory-3d-precipitate-light');

  await canvas(page).evaluate((element) => {
    const context = element.getContext('webgl2');
    assertContext(context);
    context.getExtension('WEBGL_lose_context')?.loseContext();
    function assertContext(value) { if (!value) throw new Error('WebGL2 context was not retrievable'); }
  });
  await page.locator('.three-error').waitFor();
  assert.match(await page.locator('.three-error').innerText(), /graphics context was lost/);
  assert.equal(await page.locator('.vessel-stage').isVisible(), true);
  assert.equal(await page.locator('.three-controls button:disabled').count(), 5);
  await page.getByRole('button', { name: 'Hide 3D laboratory', exact: true }).click();
  await page.locator('.laboratory-3d').waitFor({ state: 'detached' });
  assert.equal(await page.getByRole('button', { name: '3D lab', exact: true }).evaluate((button) => button === document.activeElement), true, 'Focus was not restored to the 3D toggle');
  for (let index = 0; index < 3; index += 1) {
    await open3D(page);
    assert.equal(await page.locator('.laboratory-3d canvas').count(), 1);
    assert.equal(await page.locator('.three-error').count(), 0);
    await page.getByRole('button', { name: 'Hide 3D', exact: true }).click();
    await page.locator('.laboratory-3d').waitFor({ state: 'detached' });
  }
  await page.close();
  console.log('PASS: lazy ready measure, 2D persistence, static/animated pixels, gas/precipitate sync, reduced motion, context loss, focus, and cleanup');

  const loadingPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  watch(loadingPage);
  await loadingPage.route('**/*', async (route) => {
    if (/Laboratory3D/.test(route.request().url())) await new Promise((resolve) => setTimeout(resolve, 800));
    await route.continue();
  });
  await loadingPage.goto(baseURL, { waitUntil: 'networkidle' });
  await loadingPage.getByRole('button', { name: '3D lab', exact: true }).click();
  await loadingPage.locator('.three-loading').waitFor();
  assert.match(await loadingPage.locator('.three-loading').innerText(), /2D laboratory above remains available/);
  assert.equal(await loadingPage.locator('.vessel-stage').isVisible(), true);
  await loadingPage.locator('.laboratory-3d canvas').waitFor({ timeout: 30000 });
  await loadingPage.unroute('**/*');
  await loadingPage.close();
  console.log('PASS: Suspense loading fallback keeps the 2D laboratory usable');

  const fallbackPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  watch(fallbackPage);
  await fallbackPage.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (String(type).includes('webgl')) return null;
      return original.call(this, type, ...args);
    };
  });
  await fallbackPage.goto(baseURL, { waitUntil: 'networkidle' });
  await fallbackPage.getByRole('button', { name: '3D lab', exact: true }).click();
  await fallbackPage.locator('.three-error').waitFor();
  assert.match(await fallbackPage.locator('.three-error').innerText(), /WebGL 2 is unavailable/);
  assert.equal(await fallbackPage.locator('.vessel-stage').isVisible(), true);
  assert.equal(await fallbackPage.locator('.three-controls button:disabled').count(), 5);
  const fallbackHeight = await fallbackPage.locator('.three-stage-wrap').evaluate((element) => element.getBoundingClientRect().height);
  assert.ok(fallbackHeight < 160, `Fallback left a large blank stage: ${fallbackHeight}px`);
  await fallbackPage.locator('.run-button').click();
  await fallbackPage.waitForFunction(() => document.querySelector('.run-button')?.textContent?.includes('Run again') && !document.querySelector('.analysis-status')?.textContent?.includes('Calculating'));
  assert.match(await fallbackPage.locator('.analysis-panel').innerText(), /Acid–base neutralization/);
  await capturePanel(fallbackPage, 'laboratory-3d-no-webgl');
  await fallbackPage.close();
  console.log('PASS: compact no-WebGL fallback preserves the validated 2D reaction workflow');

  for (const device of [
    { name: 'small-android-320', width: 320, height: 740, touch: true },
    { name: 'typical-phone-390', width: 390, height: 844, touch: true },
    { name: 'tablet-768', width: 768, height: 1024, touch: true },
    { name: 'desktop-1440', width: 1440, height: 1000, touch: false },
  ]) {
    const responsive = await browser.newPage({ viewport: { width: device.width, height: device.height }, isMobile: device.touch, hasTouch: device.touch, deviceScaleFactor: device.touch ? 2 : 1 });
    watch(responsive);
    const initialRequests = [];
    responsive.on('request', (request) => initialRequests.push(request.url()));
    await responsive.goto(baseURL, { waitUntil: 'networkidle' });
    assert.equal(initialRequests.some((url) => /Laboratory3D|three/i.test(url)), false, `${device.name} loaded Three.js by default`);
    await open3D(responsive, device.touch);
    await responsive.locator('.three-controls select').selectOption('low');
    await responsive.waitForTimeout(250);
    const metrics = await responsive.evaluate(() => ({
      viewport: innerWidth,
      pageWidth: document.documentElement.scrollWidth,
      panel: (() => { const rect = document.querySelector('.laboratory-3d').getBoundingClientRect(); return { left: rect.left, right: rect.right }; })(),
      canvas: (() => { const element = document.querySelector('.laboratory-3d canvas'); return { width: element.width, height: element.height }; })(),
      controls: [...document.querySelectorAll('.three-controls button, .three-controls select, .laboratory-3d-header button')].map((element) => ({ name: element.textContent || element.getAttribute('aria-label'), width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height })),
    }));
    assert.ok(metrics.pageWidth <= metrics.viewport + 1, `${device.name} overflows: ${JSON.stringify(metrics)}`);
    assert.ok(metrics.panel.left >= -1 && metrics.panel.right <= metrics.viewport + 1, `${device.name} panel is outside the viewport`);
    assert.ok(metrics.canvas.width > 0 && metrics.canvas.height > 0, `${device.name} has an empty canvas`);
    const minimumTarget = device.touch ? 44 : 24;
    assert.ok(metrics.controls.every((control) => control.width >= minimumTarget && control.height >= minimumTarget), `${device.name} target too small: ${JSON.stringify(metrics.controls)}`);
    const rotate = responsive.getByRole('button', { name: 'Rotate left', exact: true });
    if (device.touch) await rotate.tap(); else await rotate.click();
    await capturePanel(responsive, `laboratory-3d-${device.name}`);
    await assertKeyboardRotate(responsive);
    console.log(`PASS: ${device.name} layout, canvas, ${minimumTarget}px targets, visible keyboard focus, and Enter rotation`, metrics);
    await responsive.close();
  }

  assert.deepEqual(errors, [], `Browser errors:\n${errors.join('\n')}`);
  console.log('PASS: all opt-in 3D browser checks. Screenshots: screenshots/laboratory-3d-*.png');
} catch (error) {
  console.error(error);
  if (errors.length) console.error('Browser errors:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
