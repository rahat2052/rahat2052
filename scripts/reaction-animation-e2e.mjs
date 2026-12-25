/**
 * The reaction is now *seen* happening.
 *
 *   node scripts/reaction-animation-e2e.mjs   (needs `next start -p 3100`)
 *
 * Real Chromium, real mouse, laptop viewport. A learner mixes HCl and NaOH the
 * usual way; the script then samples the page every 100 ms to check that:
 *   1. the analysis panel shows the reacting strip with a rising progress bar,
 *   2. the beaker's temperature badge climbs through intermediate values,
 *   3. the strip disappears and the engine's settled numbers take over,
 *   4. the growing CO₂ case actually draws bubbles while it plays,
 *   5. `prefers-reduced-motion` still shows the settled result at once.
 */
import fs from "node:fs";
import { launchBrowser } from "./browser.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = ".browser-shots";
fs.mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const byId = (id) => `[data-testid="${id}"]`;

let failures = 0;
function check(ok, what) {
  if (ok) {
    console.log(`  ✓ ${what}`);
  } else {
    failures++;
    console.log(`  ✗ ${what}`);
  }
}

/** Click the centre of the first visible element with this selector. */
async function click(page, selector) {
  const at = await page.evaluate((sel) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length > 0);
    if (!el) return null;
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, selector);
  if (!at) throw new Error(`${selector} is not on the page`);
  await page.mouse.click(at.x, at.y);
  await sleep(120);
}

async function pickOption(page, id, text) {
  const value = await page.$eval(
    byId(id),
    (el, t) => [...el.options].find((o) => o.textContent.includes(t))?.value ?? null,
    text,
  );
  if (value === null) throw new Error(`"${text}" not offered in ${id}`);
  await page.select(byId(id), value);
  await sleep(80);
}

async function type(page, id, text) {
  await click(page, byId(id));
  await page.keyboard.down("Control");
  await page.keyboard.press("a");
  await page.keyboard.up("Control");
  await page.keyboard.type(String(text));
  await sleep(60);
}

/** Everything the page shows about the reaction right now. */
function sample(page) {
  return page.evaluate(() => {
    const text = (sel) => document.querySelector(sel)?.textContent ?? null;
    const strip = document.querySelector('[data-testid="reaction-progress"]');
    const bar = strip?.querySelector('[role="progressbar"]');
    const bubbles = document.querySelector('[data-testid="vessel-bubbles"]');
    const temps = [...document.querySelectorAll('[data-testid="vessel-temp"]')].map((n) =>
      parseFloat(n.textContent),
    );
    return {
      strip: strip !== null,
      progress: bar ? Number(bar.getAttribute("aria-valuenow")) : null,
      stripText: strip ? strip.textContent.replace(/\s+/g, " ") : null,
      temps,
      bubbles: bubbles ? Number(bubbles.getAttribute("data-bubble-count")) : 0,
      panelTemp: text('[data-testid="props-temp"]'),
      analysis: text('[data-testid="analysis-panel"]')?.replace(/\s+/g, " ").slice(0, 200) ?? null,
    };
  });
}

async function openLab(page) {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.body.innerText.includes("The bench is empty"));
}

async function placeBeaker(page) {
  await paletteTab(page, "Equipment");
  await click(page, byId("palette-beaker"));
}

async function selectBeaker(page, index) {
  const at = await page.evaluate((idx) => {
    const vessels = [...document.querySelectorAll('[data-testid="bench-item-beaker"] button')].filter(
      (el) => el.getClientRects().length > 0,
    );
    const el = vessels[idx];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, index);
  if (!at) throw new Error(`beaker ${index} is not on the bench`);
  await page.mouse.click(at.x, at.y);
  await sleep(150);
}

/** The palette's own tab, found by the word on it. */
async function paletteTab(page, label) {
  await page.evaluate((text) => {
    const tab = [...document.querySelectorAll('[role="tab"]')].find((el) =>
      el.textContent.trim().startsWith(text),
    );
    if (!tab) throw new Error(`no "${text}" tab`);
    tab.click();
  }, label);
  await sleep(200);
}

async function pickChemical(page, chemical) {
  await paletteTab(page, "Chemicals");
  await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (!el) throw new Error(`${id} is not on the page`);
    el.scrollIntoView({ block: "center" });
  }, `chem-${chemical}`);
  await sleep(120);
  await click(page, byId(`chem-${chemical}`));
  await sleep(150);
}

async function addSolution(page, chemical, molar, mL) {
  await pickChemical(page, chemical);
  await pickOption(page, "add-mode", "Solution");
  await type(page, "conc-value", molar);
  await type(page, "volume-value", mL);
  await click(page, byId("add-substance"));
}

async function addSolid(page, chemical, grams) {
  await pickChemical(page, chemical);
  await pickOption(page, "add-mode", "Solid");
  await type(page, "solid-value", grams);
  await click(page, byId("add-substance"));
}

async function pourInto(page, targetText, mL) {
  await page.$eval(byId("transfer-target"), (el, t) => {
    const option = [...el.options].find((o) => o.textContent.includes(t));
    if (!option) throw new Error(`"${t}" is not offered`);
    el.value = option.value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, targetText);
  await sleep(120);
  if (mL !== undefined) await type(page, "transfer-volume", mL);
  await click(page, byId("transfer-btn"));
}

/** Watch the page for `ms`, returning every sample with its arrival time. */
async function watch(page, ms) {
  const started = Date.now();
  const samples = [];
  while (Date.now() - started < ms) {
    samples.push({ at: Date.now() - started, ...(await sample(page)) });
    await sleep(100);
  }
  return samples;
}

async function mixingJourney(browser) {
  console.log("\nA. mixing HCl and NaOH — the change is played out");
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 768 });
  await openLab(page);

  await placeBeaker(page);
  await placeBeaker(page);
  await selectBeaker(page, 0);
  await addSolution(page, "hcl", "0.1", "50");
  await selectBeaker(page, 1);
  await addSolution(page, "naoh", "0.1", "50");
  await selectBeaker(page, 0);

  // The pour is the moment the two meet.
  await pourInto(page, "Beaker (250 mL) #2", "50");
  const samples = await watch(page, 2600);

  const withStrip = samples.filter((s) => s.strip);
  check(withStrip.length >= 3, `the reacting strip is shown (${withStrip.length} of ${samples.length} samples)`);
  const rises = withStrip.map((s) => s.progress);
  check(
    rises.length > 1 && rises[rises.length - 1] > rises[0],
    `the progress bar fills up (${rises.join(" → ")})`,
  );
  check(
    withStrip.every((s) => /Reaction in progress|বিক্রিয়া চলছে/.test(s.stripText ?? "")),
    "the strip says a reaction is in progress",
  );
  check(
    withStrip.some((s) => /display pace/.test(s.stripText ?? "")),
    "the strip says the pace is a display pace, not a measured rate",
  );

  const receiverTemps = samples.map((s) => s.temps[1]).filter((t) => Number.isFinite(t));
  const between = receiverTemps.filter((t) => t > 25.05 && t < 25.6);
  check(
    between.length > 0,
    `the beaker's temperature is seen climbing (${receiverTemps.join(" → ")})`,
  );

  const last = samples[samples.length - 1];
  check(!last.strip, "the strip is gone once the change has settled");
  check(/T = 25\.7 °C/.test(last.analysis ?? ""), `the panel settles at 25.7 °C (${last.analysis?.slice(0, 80)})`);
  check(/NaCl/.test(last.analysis ?? ""), "the products are in the report");
  check(last.panelTemp !== null && last.panelTemp.includes("25.7"), `the panel temperature settles: ${last.panelTemp}`);

  await page.screenshot({ path: `${SHOTS}/reaction-settled.png` });
  await page.close();
}

async function gasJourney(browser) {
  console.log("\nB. NaHCO₃ into HCl — the fizz is seen while the gas leaves");
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 768 });
  await openLab(page);

  await placeBeaker(page);
  await placeBeaker(page);
  await selectBeaker(page, 0);
  await addSolution(page, "hcl", "0.1", "50");
  await selectBeaker(page, 1);
  await addSolid(page, "nahco3", "1");
  await selectBeaker(page, 0);
  await pourInto(page, "Beaker (250 mL) #2");

  // A solid that has to be eaten away and gas leaving get a longer window.
  const samples = await watch(page, 5000);
  const bubbleCounts = samples.map((s) => s.bubbles);
  check(Math.max(...bubbleCounts) > 0, `bubbles are drawn while it fizzes (${bubbleCounts.join(" → ")})`);
  const stripSeen = samples.filter((s) => s.strip);
  check(stripSeen.length >= 2, `the gas reaction is played out too (${stripSeen.length} samples)`);
  const last = samples[samples.length - 1];
  check(!last.strip, "the fizzing strip finishes");
  await page.screenshot({ path: `${SHOTS}/reaction-gas-settled.png` });
  await page.close();
}

async function reducedMotionJourney(browser) {
  console.log("\nC. prefers-reduced-motion — the settled result is shown at once");
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 768 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await openLab(page);

  await placeBeaker(page);
  await placeBeaker(page);
  await selectBeaker(page, 0);
  await addSolution(page, "hcl", "0.1", "50");
  await selectBeaker(page, 1);
  await addSolution(page, "naoh", "0.1", "50");
  await selectBeaker(page, 0);
  await pourInto(page, "Beaker (250 mL) #2", "50");
  await sleep(150);

  const now = await sample(page);
  check(!now.strip, "no reacting strip with reduced motion");
  check(/T = 25\.7 °C/.test(now.analysis ?? ""), "the settled temperature is there immediately");
  await page.close();
}

const browser = await launchBrowser({ width: 1366, height: 768 });
try {
  await mixingJourney(browser);
  await gasJourney(browser);
  await reducedMotionJourney(browser);
} catch (error) {
  failures++;
  console.error("\nFAILED:", error);
} finally {
  await browser.close();
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
