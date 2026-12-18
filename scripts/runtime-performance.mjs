/** Direct production runtime measurements; no simulated scores or remote telemetry. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

if (!process.env.CHROMIUM_PATH) process.env.AWS_EXECUTION_ENV ||= '22.x';
const [{ default: chromium }, { chromium: playwright }] = await Promise.all([import('@sparticuz/chromium'), import('playwright-core')]);
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const label = process.env.PERFORMANCE_LABEL || 'current';
const outputDir = path.join('test-results', 'performance', label);
await mkdir(outputDir, { recursive: true });
const browser = await playwright.launch({
  executablePath: process.env.CHROMIUM_PATH || await chromium.executablePath(),
  headless: true,
  args: process.env.CHROMIUM_PATH ? ['--no-sandbox'] : ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const results = [];
const elapsed = async (operation) => {
  const start = performance.now();
  await operation();
  return Math.round((performance.now() - start) * 100) / 100;
};
const summarize = (values) => values.length ? ({
  count: values.length,
  mean: values.reduce((sum, value) => sum + value, 0) / values.length,
  max: Math.max(...values),
}) : ({ count: 0, mean: null, max: null });
const longTaskSummary = (entries) => ({
  count: entries.length,
  totalMs: entries.reduce((sum, item) => sum + item.duration, 0),
  maxMs: Math.max(0, ...entries.map((item) => item.duration)),
  entries,
});
const save = async () => {
  const report = {
    auditedAt: new Date().toISOString(), baseURL, label, browserVersion: browser.version(), results,
    limitations: 'Direct local production runs with Playwright device emulation and SwiftShader software WebGL. These are not physical Android/desktop certification. Network-idle and automation durations include waiting/actionability. viewRenderMs is an event-to-layout-effect mark, not pure JavaScript render time. Reaction end-to-end time includes the intentional 950 ms feedback delay and a two-frame settle; calculationMs isolates the engine. Cold 3D includes native software-WebGL initialization and is separate from warm opens. Heap comparisons follow warm-up and forced GC but are small samples, not leak certification.',
  };
  await writeFile(path.join(outputDir, 'runtime.json'), JSON.stringify(report, null, 2));
  const summary = results.map((result) => ({
    device: result.device,
    domContentLoadedMs: result.initial.domContentLoadedMs,
    loadEventMs: result.initial.loadEventMs,
    firstContentfulPaintMs: result.initial.firstContentfulPaintMs,
    initialRequests: result.initial.resources.length,
    initialTransferBytes: result.initial.resources.reduce((sum, item) => sum + item.transferSize, 0),
    threeLoadedByDefault: result.initial.threeLoadedByDefault,
    laboratoryEntryAutomationMs: result.laboratoryEntryAutomationMs,
    defaultViewRenderMs: result.default2D.viewRenderMs,
    defaultReactionCalculationMs: result.default2D.reactionCalculationMs,
    defaultReactionEndToEndMs: result.default2D.reactionEndToEndMs,
    defaultLongTasks: result.default2D.longTasks.count,
    defaultHeapDeltaBytes: result.default2D.heapDeltaBytes,
    cold3DReadyMs: result.cold3D.readyMs,
    cold3DAutomationMs: result.cold3D.automationMs,
    cold3DRequests: result.cold3D.resources.length,
    cold3DTransferBytes: result.cold3D.resources.reduce((sum, item) => sum + item.transferSize, 0),
    cold3DLongTasks: result.cold3D.longTasks.count,
    warm3DReadyMs: summarize(result.warm3DOpens.map((item) => item.readyMs)),
    optIn3DQuality: result.optIn3D.quality,
    optIn3DViewRenderMs: result.optIn3D.viewRenderMs,
    optIn3DReactionCalculationMs: result.optIn3D.reactionCalculationMs,
    optIn3DReactionEndToEndMs: result.optIn3D.reactionEndToEndMs,
    optIn3DLongTasks: result.optIn3D.longTasks.count,
    optIn3DHeapDeltaBytes: result.optIn3D.heapDeltaBytes,
    forcedHigh3D: result.forcedHigh3D ? {
      reactionEndToEndMs: result.forcedHigh3D.reactionEndToEndMs,
      reactionCalculationMs: result.forcedHigh3D.reactionCalculationMs,
      longTasks: result.forcedHigh3D.longTasks.count,
      heapDeltaBytes: result.forcedHigh3D.heapDeltaBytes,
    } : null,
  }));
  await writeFile(path.join(outputDir, 'runtime-summary.json'), JSON.stringify({ auditedAt: report.auditedAt, label, results: summary }, null, 2));
};

try {
  for (const device of [
    { name: 'desktop', viewport: { width: 1440, height: 1000 }, mobile: false, runs: 4 },
    { name: 'android-360', viewport: { width: 360, height: 800 }, mobile: true, runs: 3 },
  ]) {
    const context = await browser.newContext({ viewport: device.viewport, isMobile: device.mobile, hasTouch: device.mobile, deviceScaleFactor: device.mobile ? 2 : 1 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    await page.addInitScript(() => {
      window.__lumenLongTasks = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) window.__lumenLongTasks.push({ startTime: entry.startTime, duration: entry.duration });
      }).observe({ entryTypes: ['longtask'] });
    });
    const click = (locator) => device.mobile ? locator.tap() : locator.click();
    const readMeasure = (name) => page.evaluate((measureName) => performance.getEntriesByName(measureName, 'measure').at(-1)?.duration ?? null, name);
    const longTasks = () => page.evaluate(() => window.__lumenLongTasks);
    const heap = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const metrics = await cdp.send('Performance.getMetrics');
      return metrics.metrics.find((metric) => metric.name === 'JSHeapUsedSize')?.value ?? null;
    };
    const settleFrames = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const runReaction = async () => {
      const endToEndMs = await elapsed(async () => {
        await click(page.locator('.run-button'));
        await page.waitForFunction(() => document.querySelector('.analysis-status')?.textContent?.includes('Calculating'));
        await page.waitForFunction(() => document.querySelector('.run-button')?.textContent?.includes('Run again') && !document.querySelector('.analysis-status')?.textContent?.includes('Calculating'));
        await settleFrames();
      });
      return { endToEndMs, calculationMs: await readMeasure('lumen-reaction-calculation'), intentionalFeedbackDelayMs: 950, settleFrames: 2 };
    };
    const measureViews = async (iterations) => {
      const switches = [];
      for (let index = 0; index < iterations; index += 1) {
        for (const [view, selector] of [['molecules', '.molecular-view'], ['analysis', '.equation-card'], ['laboratory', '.vessel-stage']]) {
          const automationMs = await elapsed(async () => {
            await click(page.locator(`#workspace-tab-${view}`));
            await page.waitForFunction((expected) => document.querySelector('#lab-workspace')?.getAttribute('data-workspace-view') === expected, view);
            await page.locator(selector).waitFor();
            await page.waitForFunction(() => performance.getEntriesByName('lumen-view-render', 'measure').length > 0);
          });
          switches.push({ view, automationMs, renderMs: await readMeasure('lumen-view-render') });
        }
      }
      return {
        viewSwitches: switches,
        viewSwitchAutomationMs: summarize(switches.map((item) => item.automationMs)),
        viewRenderMs: summarize(switches.map((item) => item.renderMs).filter((value) => value != null)),
      };
    };
    const reactionMetrics = async (runs) => {
      await runReaction();
      const taskCount = (await longTasks()).length;
      const heapBeforeBytes = await heap();
      const reactionRuns = [];
      for (let index = 0; index < runs; index += 1) reactionRuns.push(await runReaction());
      const heapAfterBytes = await heap();
      const entries = await longTasks();
      return {
        heapBeforeBytes, heapAfterBytes,
        heapDeltaBytes: heapBeforeBytes == null || heapAfterBytes == null ? null : heapAfterBytes - heapBeforeBytes,
        reactionRuns,
        reactionEndToEndMs: summarize(reactionRuns.map((item) => item.endToEndMs)),
        reactionCalculationMs: summarize(reactionRuns.map((item) => item.calculationMs).filter((value) => value != null)),
        longTasks: longTaskSummary(entries.slice(taskCount)),
      };
    };

    try {
      const initialLoadMs = await elapsed(() => page.goto(baseURL, { waitUntil: 'networkidle' }));
      await page.locator('.lab-page').waitFor();
      const initial = await page.evaluate(() => {
        const navigation = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource').map((entry) => ({ name: entry.name, initiatorType: entry.initiatorType, transferSize: entry.transferSize, decodedBodySize: entry.decodedBodySize, duration: entry.duration }));
        return {
          domContentLoadedMs: navigation.domContentLoadedEventEnd,
          loadEventMs: navigation.loadEventEnd,
          firstContentfulPaintMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
          resources,
          threeLoadedByDefault: resources.some((entry) => /three|Laboratory3D/i.test(entry.name)),
          hardware: { cores: navigator.hardwareConcurrency, deviceMemory: navigator.deviceMemory ?? null, coarsePointer: matchMedia('(pointer: coarse)').matches },
        };
      });
      assert.equal(initial.threeLoadedByDefault, false, `${device.name} loaded Three.js by default`);

      if (device.mobile) {
        await click(page.locator('.mobile-nav').getByRole('button', { name: 'Chem', exact: true }));
        await page.locator('.chemical-explorer-page').waitFor();
      } else {
        await click(page.locator('.sidebar').getByRole('button', { name: 'Chemical Explorer', exact: true }));
        await page.locator('.chemical-explorer-page').waitFor();
      }
      const laboratoryEntryAutomationMs = await elapsed(async () => {
        if (device.mobile) await click(page.locator('.mobile-nav').getByRole('button', { name: 'Lab', exact: true }));
        else await click(page.locator('.sidebar').getByRole('button', { name: 'Laboratory', exact: true }));
        await page.locator('.lab-page').waitFor();
      });

      await runReaction(); // Warm lazy analysis and one-time progress writes before all heap comparisons.
      const defaultViews = await measureViews(6);
      const defaultReactions = await reactionMetrics(device.runs);
      const defaultEntries = await longTasks();
      const default2D = { ...defaultViews, ...defaultReactions, phaseLongTasks: longTaskSummary(defaultEntries) };

      const defaultTaskCount = defaultEntries.length;
      const cold3DAutomationMs = await elapsed(async () => {
        await click(page.getByRole('button', { name: '3D lab', exact: true }));
        await page.locator('.laboratory-3d canvas').waitFor({ timeout: 30000 });
        await page.waitForFunction(() => performance.getEntriesByName('lumen-3d-load', 'measure').length > 0);
        await settleFrames();
      });
      const coldEntries = await longTasks();
      const cold3D = {
        automationMs: cold3DAutomationMs,
        readyMs: await readMeasure('lumen-3d-load'),
        quality: await page.locator('.laboratory-3d').getAttribute('data-quality'),
        animated: await page.locator('.laboratory-3d').getAttribute('data-animated') === 'true',
        resources: await page.evaluate(() => performance.getEntriesByType('resource').filter((entry) => /three|Laboratory3D/i.test(entry.name)).map((entry) => ({ name: entry.name, transferSize: entry.transferSize, decodedBodySize: entry.decodedBodySize, duration: entry.duration }))),
        longTasks: longTaskSummary(coldEntries.slice(defaultTaskCount)),
      };
      assert.equal(await page.locator('.laboratory-3d canvas').count(), 1);
      assert.equal(await page.locator('.vessel-stage').isVisible(), true);

      const optInViews = await measureViews(1);
      const optInReactions = await reactionMetrics(device.runs);
      const optInEntries = await longTasks();
      const optIn3D = {
        ...optInViews, ...optInReactions,
        quality: cold3D.quality, animated: cold3D.animated,
        phaseLongTasks: longTaskSummary(optInEntries.slice(coldEntries.length)),
      };

      let forcedHigh3D = null;
      if (!device.mobile) {
        await page.locator('.three-controls select').selectOption('high');
        await page.waitForTimeout(400);
        await settleFrames();
        assert.equal(await page.locator('.laboratory-3d').getAttribute('data-animated'), 'true');
        const highTaskCount = (await longTasks()).length;
        const highReactions = await reactionMetrics(2);
        const highEntries = await longTasks();
        forcedHigh3D = { ...highReactions, quality: 'high', animated: true, phaseLongTasks: longTaskSummary(highEntries.slice(highTaskCount)) };
        await page.locator('.three-controls select').selectOption('low');
      }

      const warm3DOpens = [];
      for (let index = 0; index < 2; index += 1) {
        await click(page.getByRole('button', { name: 'Hide 3D', exact: true }));
        await page.locator('.laboratory-3d').waitFor({ state: 'detached' });
        const taskCount = (await longTasks()).length;
        const automationMs = await elapsed(async () => {
          await click(page.getByRole('button', { name: '3D lab', exact: true }));
          await page.locator('.laboratory-3d canvas').waitFor({ timeout: 30000 });
          await page.waitForFunction(() => performance.getEntriesByName('lumen-3d-load', 'measure').length > 0);
        });
        const entries = await longTasks();
        warm3DOpens.push({ automationMs, readyMs: await readMeasure('lumen-3d-load'), longTasks: longTaskSummary(entries.slice(taskCount)) });
      }
      await click(page.getByRole('button', { name: 'Hide 3D', exact: true }));
      await page.locator('.laboratory-3d').waitFor({ state: 'detached' });
      assert.deepEqual(errors, [], `${device.name} browser errors: ${errors.join('\n')}`);

      results.push({ device: device.name, viewport: device.viewport, initialLoadMs, initial, laboratoryEntryAutomationMs, default2D, cold3D, optIn3D, forcedHigh3D, warm3DOpens, heapAfterWarmReopenBytes: await heap(), errors });
      await save();
      console.log(`${device.name}: DCL=${initial.domContentLoadedMs.toFixed(1)}ms FCP=${initial.firstContentfulPaintMs?.toFixed(1)}ms defaultRender=${default2D.viewRenderMs.mean?.toFixed(2) ?? 'n/a'}ms calc=${default2D.reactionCalculationMs.mean?.toFixed(3) ?? 'n/a'}ms cold3D=${cold3D.readyMs?.toFixed(1) ?? 'n/a'}ms warm3D=${warm3DOpens.map((item) => item.readyMs?.toFixed(1)).join('/')}ms optInCalc=${optIn3D.reactionCalculationMs.mean?.toFixed(3) ?? 'n/a'}ms`);
    } finally {
      await context.close();
    }
  }
} finally {
  await save();
  await browser.close();
}
console.log(`Runtime reports: ${path.join(outputDir, 'runtime.json')} and runtime-summary.json`);
