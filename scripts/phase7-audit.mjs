/**
 * PHASE 7 — complete integration & quality audit (real Chromium).
 *
 * Extends scripts/browser-journeys.mjs with the Phase-7 acceptance sweep:
 *   S1  full 11-step workflow in ONE continuous session
 *   S2  responsive layout sweep (6 viewports × 9 routes, Android UA)
 *   S3  touch controls (tap + real touch drag on an Android viewport)
 *   S4  performance budgets (navigation timing + transfer sizes)
 *   S5  accessibility (axe-core WCAG A/AA + skip-link + keyboard)
 *   S6  error handling (404s, invalid inputs, capacity limits)
 *   S7  data conservation (volume/moles across transfers, save roundtrip)
 *   S8  security (headers, XSS payloads, secret scan)
 *   S9  printable report + print CSS
 *
 *   node scripts/phase7-audit.mjs   (needs `next start -p 3100`)
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import zlib from "node:zlib";
import { execSync } from "node:child_process";

function ensureChromiumLibs(execPath) {
  let missing = true;
  try {
    const out = execSync(`ldd "${execPath}" 2>/dev/null | grep -c "not found" || true`)
      .toString()
      .trim();
    missing = out !== "0";
  } catch {
    missing = false;
  }
  if (!missing) return;
  const libDir = "/tmp/uvslab-chromium-libs";
  if (!fs.existsSync(`${libDir}/lib/libnspr4.so`)) {
    fs.mkdirSync(libDir, { recursive: true });
    const tar = zlib.brotliDecompressSync(
      fs.readFileSync(new URL("../node_modules/@sparticuz/chromium/bin/al2023.tar.br", import.meta.url)),
    );
    fs.writeFileSync(`${libDir}/al2023.tar`, tar);
    execSync(`tar -xf ${libDir}/al2023.tar -C ${libDir}`);
  }
  process.env.LD_LIBRARY_PATH = [`${libDir}/lib`, process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
}

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = ".browser-shots";
fs.mkdirSync(SHOTS, { recursive: true });

const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

const results = []; // { section, name, ok, detail }
const consoleIssues = []; // console errors / page errors / failed requests
const perf = {}; // measured numbers for the report

function check(section, name, ok, detail = "") {
  results.push({ section, name, ok: !!ok, detail: String(detail) });
  console.log(`${ok ? "OK  " : "FAIL"} [${section}] ${name}${detail ? ` — ${detail}` : ""}`);
  return ok;
}

const executablePath = await chromium.executablePath();
ensureChromiumLibs(executablePath);
const browser = await puppeteer.launch({
  args: [...chromium.args, "--no-sandbox"],
  executablePath,
  headless: true,
  defaultViewport: { width: 1280, height: 900 },
});
const page = await browser.newPage();
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const text = m.text();
  const url = page.url();
  // Expected noise: S6 deliberately navigates to 404 URLs — the browser
  // logs the failed resource load. Everything else is a real issue.
  if (text.includes("404") && /not-a-page|no-such-/.test(url)) return;
  consoleIssues.push({ kind: "console", text, url });
});
page.on("pageerror", (e) =>
  consoleIssues.push({ kind: "pageerror", text: String(e?.message ?? e), url: page.url() }),
);
page.on("requestfailed", (r) =>
  consoleIssues.push({ kind: "reqfail", text: `${r.url()} — ${r.failure()?.errorText}`, url: page.url() }),
);

const waitText = (t, timeout = 10000) =>
  page
    .waitForFunction((txt) => document.body.innerText.includes(txt), { timeout }, t)
    .catch((e) => {
      throw new Error(`timeout waiting for text: "${t}" (${e.message})`);
    });

const clickButton = (needle) =>
  page.evaluate((n) => {
    // Prefer a VISIBLE match — hidden helpers (e.g. the mobile panel
    // switcher rendered at lg:hidden) share label text with real controls.
    const matches = [...document.querySelectorAll("button")].filter((b) => b.textContent.includes(n));
    const el =
      matches.find((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }) ?? matches[0];
    if (!el) throw new Error(`button not found: ${n}`);
    el.click();
  }, needle);

const clickTestId = (id) =>
  page.evaluate((i) => {
    const el = document.querySelector(`[data-testid="${i}"]`);
    if (!el) throw new Error(`element not found: ${i}`);
    el.click();
  }, id);

const selectOption = (testid, optionNeedle) =>
  page.evaluate(
    (tid, needle) => {
      const sel = document.querySelector(`[data-testid="${tid}"]`);
      if (!sel) throw new Error(`select not found: ${tid}`);
      const opt =
        [...sel.options].find((o) => o.value === needle) ??
        [...sel.options].find((o) => o.textContent.includes(needle) || o.value === needle);
      if (!opt) throw new Error(`option not found: ${needle} in ${tid}`);
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
      setter.call(sel, opt.value);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    },
    testid,
    optionNeedle,
  );

const setInput = (testid, value) =>
  page.evaluate(
    (tid, v) => {
      const el = document.querySelector(`[data-testid="${tid}"]`);
      if (!el) throw new Error(`input not found: ${tid}`);
      const proto =
        el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      setter.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    },
    testid,
    value,
  );

const selectVessel = (testid, index) =>
  page.evaluate(
    (tid, i) => {
      const svgs = document.querySelectorAll(`[data-testid="${tid}"] svg`);
      if (!svgs[i]) throw new Error(`vessel ${tid}[${i}] not found`);
      svgs[i].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    },
    testid,
    index,
  );

const propsVolume = () =>
  page.evaluate(() => {
    const dd = document.querySelector('[data-testid="props-state"] dd');
    return dd ? dd.textContent.trim() : "";
  });

async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    check("fatal", name, false, e.message);
  }
  await page.screenshot({ path: `${SHOTS}/p7-${name}.png` }).catch(() => {});
}

/* ================================================================ S1 */
const WORKFLOW_NAME = `Phase7 workflow ${Date.now()}`;
await step("S1-workflow", async () => {
  // 1. Open the laboratory
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");
  check("S1", "1. open laboratory", true);

  // 2. Place equipment — Quick start gives labelled Beaker A / Beaker B,
  //    plus a test tube placed from the palette.
  await clickButton("Quick start");
  await waitText("Beaker A");
  await clickTestId("palette-test-tube");
  await waitText("Test tube");
  const placed = await page.evaluate(
    () =>
      document.querySelectorAll('[data-testid="bench-item-beaker"]').length === 2 &&
      document.querySelectorAll('[data-testid="bench-item-test-tube"]').length === 1,
  );
  check("S1", "2. place equipment (2 beakers + test tube)", placed);
  // Placing the test tube re-selects it; pick Beaker A as the target vessel.
  await selectVessel("bench-item-beaker", 0);

  // 3. Select chemicals — searchable inventory with category filters.
  await clickButton("Chemicals");
  await page.waitForSelector('[data-testid="chem-search"]', { timeout: 5000 });
  await setInput("chem-search", "hydrochloric");
  await page.waitForFunction(
    () =>
      !!document.querySelector('[data-testid="chem-hcl"]') &&
      !document.querySelector('[data-testid="chem-naoh"]'),
    { timeout: 5000 },
  );
  await clickTestId("chem-hcl");
  check("S1", "3. select chemical via searchable inventory", true, "search filtered to HCl");
  // Desktop regression guard: a palette pick must not detach the panel
  // into an unclosable bottom sheet at lg widths (computed position).
  const desktopInFlow = await page.evaluate(() => {
    const t = document.querySelector('[data-testid="props-title"]');
    const w = t?.closest("div.fixed");
    return w ? getComputedStyle(w).position !== "fixed" : false;
  });
  check("S1", "3b. desktop: properties panel stays in the grid after palette pick", desktopInFlow);

  // 4. Enter quantities and concentrations → 5. add substances.
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");

  await selectVessel("bench-item-beaker", 1);
  await setInput("add-chem-select", "naoh");
  // ensure mode is solution (naoh auto-switches to solid)
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await waitText("Added Sodium hydroxide");
  const contentsRows = await page.evaluate(
    () => document.querySelectorAll('[data-testid="props-contents"] li').length,
  );
  check("S1", "4–5. quantities/concentrations entered and substances added", contentsRows === 1,
    `beaker B rows=${contentsRows}`);

  // 6. Transfer substances A → B with conservation.
  await selectVessel("bench-item-beaker", 0);
  const volA0 = await propsVolume();
  await selectOption("transfer-target", "Beaker B");
  await clickTestId("transfer-btn");
  await waitText("Poured 50 mL");
  await selectVessel("bench-item-beaker", 0);
  const volA1 = await propsVolume();
  await selectVessel("bench-item-beaker", 1);
  const volB1 = await propsVolume();
  const rowsB = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-testid="props-contents"] li')];
    return rows.map((r) => r.textContent);
  });
  const conserved =
    volA0.startsWith("50 / 250") && volA1.startsWith("0 / 250") && volB1.startsWith("100 / 250");
  check("S1", "6. transfer A→B conserves volume", conserved, `A ${volA0}→${volA1}, B ${volB1}`);
  // They react on contact: 0.005 mol HCl + 0.005 mol NaOH leave 0.005 mol NaCl.
  const salt = rowsB.some((t) => t.startsWith("NaCl") && /0\.005\s*mol/.test(t));
  const reagentLeft = rowsB.some((t) => /^(HCl|NaOH)/.test(t));
  check("S1", "6b. contents updated (0.005 mol NaCl, no reagent left)", salt && !reagentLeft,
    `rows=${JSON.stringify(rowsB)}`);

  // 7. Mix substances — stirrer homogenises Beaker B.
  await clickButton("Equipment"); // back from the Chemicals tab
  await page.waitForSelector('[data-testid="palette-stirrer"]', { timeout: 5000 });
  await clickTestId("palette-stirrer");
  await waitText("Stir");
  await selectVessel("bench-item-stirrer", 0);
  await selectOption("tool-target", "Beaker B");
  await clickTestId("stir-btn");
  await waitText("homogeneous");
  check("S1", "7. mix substances (stirrer)", true);

  // 8. Execute supported reaction → 9. scientific outcomes.
  await selectVessel("bench-item-beaker", 1);
  await waitText("HCl + NaOH → NaCl + H2O");
  await waitText("pH = 7.00");
  await waitText("validated");
  check("S1", "8–9. reaction executed + outcomes calculated", true,
    "HCl + NaOH → NaCl + H2O · pH = 7.00 · validated");

  // 10. Visual results — pH strip, particle mini-view, liquid fill.
  // Phase-6 tabbed panel: the particle schematic lives under the Analysis tab.
  await clickTestId("tab-analysis");
  const visuals = await page.evaluate(() => ({
    ph: document.querySelector('[data-testid="ph-strip"]')?.getAttribute("data-ph") ?? null,
    particles: !!document.querySelector('[data-testid="particle-view"]'),
    particleRows: document.querySelectorAll('[data-testid="particle-species"]').length,
    fill: !!document.querySelector('[data-testid="bench-item-beaker"] [data-testid="vessel-fill"]'),
  }));
  check("S1", "10. visual results (pH strip + particle view + liquid fill)",
    visuals.ph === "7" && visuals.particles && visuals.particleRows > 0 && visuals.fill,
    JSON.stringify(visuals));

  // 11. Save and reload experiments.
  await clickTestId("save-lab");
  await setInput("save-name", WORKFLOW_NAME);
  await clickTestId("save-confirm");
  await waitText("Saved locally");
  await clickTestId("clear-lab");
  await waitText("The bench is empty");
  await clickTestId("open-lab");
  await waitText(WORKFLOW_NAME);
  await page.evaluate((n) => {
    const el = [...document.querySelectorAll("button")].find((b) => b.textContent.includes(n));
    if (!el) throw new Error("saved entry not found");
    el.click();
  }, WORKFLOW_NAME);
  await waitText("Beaker A");
  await selectVessel("bench-item-beaker", 1);
  await waitText("pH = 7.00");
  const volB2 = await propsVolume();
  check("S1", "11. save → clear → reload restores session", volB2.startsWith("100 / 250"),
    `B after reload: ${volB2}`);
});

/* ================================================================ S2 */
const ROUTES = ["/", "/lab", "/experiments", "/periodic-table", "/chemicals", "/calculators", "/learn", "/my-experiments", "/about"];
const VIEWPORTS = [
  { name: "320x568 (small Android)", width: 320, height: 568, mobile: true },
  { name: "390x844 (Pixel-class)", width: 390, height: 844, mobile: true },
  { name: "768x1024 (tablet)", width: 768, height: 1024, mobile: true },
  { name: "1024x768 (small laptop)", width: 1024, height: 768, mobile: false },
  { name: "1440x900 (desktop)", width: 1440, height: 900, mobile: false },
  { name: "1920x1080 (large desktop)", width: 1920, height: 1080, mobile: false },
];
await step("S2-responsive", async () => {
  let failures = 0;
  const details = [];
  for (const vp of VIEWPORTS) {
    await page.setUserAgent(vp.mobile ? ANDROID_UA : navigatorUaFallback());
    await page.setViewport({ width: vp.width, height: vp.height, isMobile: vp.mobile, hasTouch: vp.mobile });
    for (const route of ROUTES) {
      await page.goto(`${BASE}${route}`, { waitUntil: "load" });
      await new Promise((r) => setTimeout(r, 150));
      // Not innerWidth: on a phone it grows with the overflow and hides it.
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      if (overflow > 1) {
        failures++;
        details.push(`${vp.name} ${route}: +${overflow}px`);
      }
    }
  }
  check("S2", `responsive: no horizontal overflow (${VIEWPORTS.length} viewports × ${ROUTES.length} routes)`,
    failures === 0, failures === 0 ? "54 combinations clean" : details.join("; "));

  // Mobile menu opens and navigates. A click before hydration would be lost.
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.getAttribute("aria-controls") === "mobile-menu");
    if (!b) throw new Error("menu button missing");
    b.click();
  });
  const menuOk = await page.evaluate(() => {
    const m = document.getElementById("mobile-menu");
    return !!m && m.innerText.includes("Virtual Lab") && m.getBoundingClientRect().height > 0;
  });
  check("S2", "mobile hamburger menu opens with all destinations", menuOk);
  await page.setUserAgent(navigatorUaFallback());
});

function navigatorUaFallback() {
  return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
}

/* ================================================================ S3 */
await step("S3-touch", async () => {
  await page.setUserAgent(ANDROID_UA);
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");

  // Tap the sheet button → palette sheet opens (real touch tap).
  await page.touchscreen.tap(...(await centerOf('[data-testid="sheet-palette"]')));
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="palette-beaker"]');
      return el && el.getBoundingClientRect().width > 0;
    },
    { timeout: 5000 },
  );

  // Tap a palette card → equipment placed.
  await page.touchscreen.tap(...(await centerOf('[data-testid="palette-beaker"]')));
  await waitText("Beaker (250 mL)");

  // Close the sheet via its backdrop (y must clear the sticky 56 px header).
  await page.touchscreen.tap(195, 100);
  await new Promise((r) => setTimeout(r, 400));
  const paletteClosed = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="palette-beaker"]');
    return !el || el.getBoundingClientRect().width === 0;
  });
  check("S3", "backdrop tap closes the palette sheet", paletteClosed);

  // Real touch drag: move the beaker.
  const before = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="bench-item-beaker"]');
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, left: getComputedStyle(el).left };
  });
  await page.touchscreen.touchStart(before.x, before.y);
  for (let i = 1; i <= 6; i++) {
    await page.touchscreen.touchMove(before.x + i * 12, before.y + i * 8);
    await new Promise((r) => setTimeout(r, 30));
  }
  await page.touchscreen.touchEnd();
  await new Promise((r) => setTimeout(r, 300));
  const after = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="bench-item-beaker"]');
    return getComputedStyle(el).left;
  });
  check("S3", "touch drag moves equipment", after !== before.left, `${before.left} → ${after}`);

  // Tap to select, then open the properties sheet (mobile sheet flow).
  await page.touchscreen.tap(...(await centerOf('[data-testid="bench-item-beaker"] svg')));
  await new Promise((r) => setTimeout(r, 200));
  await page.touchscreen.tap(...(await centerOf('[data-testid="sheet-properties"]')));
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="props-title"]');
      return el && el.getBoundingClientRect().height > 0;
    },
    { timeout: 5000 },
  );
  const selected = await page.evaluate(
    () => !!document.querySelector('[data-testid="props-title"]'),
  );
  check("S3", "tap selects equipment and opens properties sheet", selected);
  await page.setUserAgent(navigatorUaFallback());
  await page.setViewport({ width: 1280, height: 900 });
});

async function centerOf(sel) {
  const box = await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) throw new Error(`not found: ${s}`);
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, sel);
  return [box.x, box.y];
}

/* ================================================================ S4 */
await step("S4-performance", async () => {
  await page.setViewport({ width: 1440, height: 900 });
  await page.setCacheEnabled(false); // fresh network fetches every route
  // Chrome's Resource Timing reports 0-byte sizes in this headless build,
  // so wire bytes come from CDP Network.loadingFinished.encodedDataLength.
  const cdp = await page.createCDPSession();
  await cdp.send("Network.enable");
  let netBytes = 0;
  let netLoads = 0;
  cdp.on("Network.loadingFinished", (p) => {
    netBytes += p.encodedDataLength;
    netLoads += 1;
  });
  const budgets = { loadMs: 8000, totalBytes: 2_000_000 };
  const details = [];
  let overBudget = 0;
  for (const route of ["/", "/lab", "/experiments", "/periodic-table"]) {
    netBytes = 0;
    netLoads = 0;
    await page.goto(`${BASE}${route}`, { waitUntil: "load" });
    await new Promise((r) => setTimeout(r, 300)); // let late loads report
    const m = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const res = performance.getEntriesByType("resource");
      return {
        loadMs: Math.round(nav.loadEventEnd),
        dclMs: Math.round(nav.domContentLoadedEventEnd),
        requests: res.length,
      };
    });
    m.bytes = netBytes;
    m.cdpLoads = netLoads;
    perf[route] = m;
    if (m.loadMs > budgets.loadMs || m.bytes > budgets.totalBytes) {
      overBudget++;
      details.push(`${route}: ${m.loadMs}ms / ${m.bytes}B`);
    }
    check("S4", `performance ${route}`, m.loadMs <= budgets.loadMs && m.bytes <= budgets.totalBytes,
      `${m.loadMs} ms · ${(m.bytes / 1024).toFixed(0)} KB · ${m.requests} requests`);
  }
  check("S4", "performance budgets (load ≤ 8 s, transfer ≤ 2 MB)", overBudget === 0,
    overBudget === 0 ? JSON.stringify(perf) : details.join("; "));
  await page.setCacheEnabled(true);
});

/* ================================================================ S5 */
const AXE_PAGES = ["/", "/lab", "/experiments", "/periodic-table", "/calculators", "/chemicals", "/learn", "/about"];
await step("S5-a11y", async () => {
  const axeSource = fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8");
  const seriousDetails = [];
  const minorDetails = [];
  for (const route of AXE_PAGES) {
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle0" });
    await page.evaluate(axeSource); // CDP evaluate — not subject to page CSP
    const res = await page.evaluate(async () => {
      const r = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
      return r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        help: v.help,
      }));
    });
    const serious = res.filter((v) => v.impact === "serious" || v.impact === "critical");
    const minor = res.filter((v) => v.impact !== "serious" && v.impact !== "critical");
    if (serious.length) seriousDetails.push(`${route}: ${serious.map((v) => `${v.id}(${v.nodes})`).join(", ")}`);
    if (minor.length) minorDetails.push(`${route}: ${minor.map((v) => `${v.id}/${v.impact}(${v.nodes})`).join(", ")}`);
    check("S5", `axe WCAG A/AA — serious/critical on ${route}`, serious.length === 0,
      serious.length === 0 ? "clean" : serious.map((v) => v.id).join(", "));
  }
  if (minorDetails.length) console.log(`  (non-blocking axe findings) ${minorDetails.join(" | ")}`);
  perf.axeMinor = minorDetails;
  perf.axeSerious = seriousDetails;

  // Skip link: first Tab focuses it, Enter jumps to #main.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.body.focus());
  await page.keyboard.press("Tab");
  const skipFocused = await page.evaluate(() =>
    document.activeElement?.classList.contains("skip-link"),
  );
  check("S5", "skip link is the first tab stop", skipFocused);
  await page.keyboard.press("Enter");
  const skipTarget = await page.evaluate(() => location.hash === "#main");
  check("S5", "skip link jumps to main content", skipTarget);

  // Keyboard: focus a bench item's select button, Enter selects it.
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await page.evaluate(() => {
    const btn = document.querySelector('[data-testid="bench-item-beaker"] button');
    btn.focus();
  });
  await page.keyboard.press("Enter");
  const kbSelected = await page.evaluate(
    () => document.querySelector('[data-testid="props-title"]')?.textContent?.includes("Beaker A"),
  );
  check("S5", "keyboard Enter selects a bench item", kbSelected);

  // axe against a WORKING bench (analysis, pH strip, particles all rendered).
  await setInput("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");
  await setInput("add-chem-select", "naoh");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("pH = 7.00");
  // Open the Analysis tab so the full Phase-6 result view is axe-scanned too.
  await clickTestId("tab-analysis");
  await page.evaluate(axeSource);
  const labLoaded = await page.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return r.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
  });
  check("S5", "axe WCAG A/AA — serious/critical on /lab with active analysis",
    labLoaded.length === 0, labLoaded.length === 0 ? "clean" : labLoaded.join(" ;; "));
});

/* ================================================================ S6 */
await step("S6-errors", async () => {
  // 404 status for unknown routes.
  const r1 = await page.goto(`${BASE}/definitely-not-a-page`, { waitUntil: "load" });
  check("S6", "unknown route → HTTP 404", r1.status() === 404, `status=${r1.status()}`);
  const notFoundUi = await page.evaluate(() => document.body.innerText.includes("Page not found"));
  check("S6", "404 renders friendly UI", notFoundUi);

  // 404 status for unknown experiment id.
  const r2 = await page.goto(`${BASE}/experiments/no-such-experiment`, { waitUntil: "load" });
  check("S6", "unknown experiment id → HTTP 404", r2.status() === 404, `status=${r2.status()}`);

  // Malformed report id → REAL404 from the proxy (before the shell).
  const r3 = await page.goto(`${BASE}/report/no-such-report`, { waitUntil: "load" });
  check("S6", "malformed report id → HTTP 404", r3.status() === 404, `status=${r3.status()}`);

  // Well-formed but absent id holds client-local data → honest in-page state.
  await page.goto(`${BASE}/report/ws-00000000-0000-4000-8000-000000000000`, {
    waitUntil: "networkidle0",
  });
  await waitText("was not found in this browser");
  check("S6", "unknown well-formed report id → honest missing state", true);

  // Invalid inputs rejected with visible errors, state unchanged.
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await setInput("add-chem-select", "nacl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "200");
  await clickTestId("add-substance");
  await waitText("Added Sodium chloride");
  // Overfill attempt.
  await setInput("volume-value", "200");
  await clickTestId("add-substance");
  await waitText("Not enough space");
  const volAfterOverfill = await propsVolume();
  check("S6", "over-capacity addition rejected, volume unchanged",
    volAfterOverfill.startsWith("200 / 250"), volAfterOverfill);

  // Negative solid amount.
  await selectOption("add-mode", "solid");
  await setInput("solid-value", "-5");
  await clickTestId("add-substance");
  await waitText("must be greater than zero");
  check("S6", "negative solid amount rejected", true);

  // Empty concentration.
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "");
  await clickTestId("add-substance");
  await waitText("must be greater than zero");
  check("S6", "empty concentration rejected", true);

  // A temperature beyond the model's range is refused with the reason.
  await setInput("temp-input", "9999");
  await clickTestId("temp-apply");
  await waitText("Choose a temperature from 0 to 100 °C");
  const t = await page.evaluate(
    () => document.querySelector('[data-testid="props-temp"]')?.textContent ?? "",
  );
  check("S6", "temperature beyond the model's range (0–100 °C) refused, value unchanged",
    t.trim() === "25 °C", t.trim());

  // Emptying the temperature field must not snap to 0 °C.
  await setInput("temp-input", "");
  await clickTestId("temp-apply");
  await waitText("Enter the temperature as a number");
  const t2 = await page.evaluate(
    () => document.querySelector('[data-testid="props-temp"]')?.textContent ?? "",
  );
  check("S6", "cleared temperature field keeps current value", t2.trim() === "25 °C", t2.trim());
});

/* ================================================================ S7 */
await step("S7-consistency", async () => {
  // Undo/redo restore exact contents.
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await setInput("add-chem-select", "agno3");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await waitText("Added Silver nitrate");
  const beforeUndo = await page.evaluate(
    () => document.querySelector('[data-testid="props-contents"]')?.innerText ?? "",
  );
  await clickTestId("undo-btn");
  await selectVessel("bench-item-beaker", 0); // undo clears selection — reselect
  const afterUndo = await page.evaluate(
    () => document.querySelector('[data-testid="props-contents"]')?.innerText ??
      (document.body.innerText.includes("Empty.") ? "Empty." : ""),
  );
  const undone = afterUndo.includes("Empty");
  await clickTestId("redo-btn");
  await selectVessel("bench-item-beaker", 0); // redo clears selection too
  const afterRedo = await page.evaluate(
    () => document.querySelector('[data-testid="props-contents"]')?.innerText ?? "",
  );
  check("S7", "undo clears / redo restores identical contents",
    undone && afterRedo === beforeUndo, `undo→"${afterUndo.slice(0, 40)}" redo match=${afterRedo === beforeUndo}`);

  // Save roundtrip equality (contents text before vs after reload).
  const name = `Consistency ${Date.now()}`;
  await clickTestId("save-lab");
  await setInput("save-name", name);
  await clickTestId("save-confirm");
  await waitText("Saved locally");
  await clickTestId("clear-lab");
  await waitText("The bench is empty");
  await clickTestId("open-lab");
  await waitText(name);
  await page.evaluate((n) => {
    const el = [...document.querySelectorAll("button")].find((b) => b.textContent.includes(n));
    el.click();
  }, name);
  await waitText("Beaker A");
  await selectVessel("bench-item-beaker", 0);
  const restoredContents = await page.evaluate(
    () => document.querySelector('[data-testid="props-contents"]')?.innerText ?? "",
  );
  check("S7", "save → reload roundtrip keeps contents byte-identical",
    restoredContents === beforeUndo, `equal=${restoredContents === beforeUndo}`);
});

/* ================================================================ S8 */
await step("S8-security", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "load" });
  const headers = await page.evaluate(async () => {
    const r = await fetch("/lab", { method: "HEAD" });
    const g = (k) => r.headers.get(k);
    return {
      nosniff: g("x-content-type-options"),
      csp: g("content-security-policy"),
      frame: g("x-frame-options"),
      referrer: g("referrer-policy"),
      permissions: g("permissions-policy"),
      coop: g("cross-origin-opener-policy"),
    };
  });
  check("S8", "security headers present (nosniff, CSP, frame-options, referrer, permissions, COOP)",
    headers.nosniff === "nosniff" && !!headers.csp && headers.frame === "DENY" &&
      !!headers.referrer && !!headers.permissions && !!headers.coop,
    JSON.stringify(headers));

  // XSS via save name — must render as inert text.
  const payload = `<img src=x onerror="window.__xss=1"><script>window.__xss2=1</script>`;
  await clickTestId("save-lab");
  await setInput("save-name", payload);
  await clickTestId("save-confirm");
  await waitText("Saved locally");
  await clickTestId("open-lab");
  await new Promise((r) => setTimeout(r, 300));
  const xss = await page.evaluate(() => ({
    ran1: window.__xss === 1,
    ran2: window.__xss2 === 1,
    injectedImg: !!document.querySelector('img[src="x"]'),
    injectedScript: [...document.querySelectorAll("script")].some((s) =>
      (s.textContent ?? "").includes("window.__xss2"),
    ),
    shownAsText: document.body.innerText.includes("<img src=x"),
  }));
  check("S8", "XSS payload in session name stays inert text",
    !xss.ran1 && !xss.ran2 && !xss.injectedImg && xss.shownAsText, JSON.stringify(xss));

  // XSS via chemical search field (fresh page — also closes any dialog).
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Chemicals").catch(() => {});
  await setInput("chem-search", `<script>window.__xss3=1</script>`).catch(() => {});
  await new Promise((r) => setTimeout(r, 300));
  const xss3 = await page.evaluate(() => ({
    ran: window.__xss3 === 1,
    scripts: [...document.querySelectorAll("script")].some((s) =>
      (s.textContent ?? "").includes("__xss3"),
    ),
  }));
  check("S8", "XSS payload in search field stays inert", !xss3.ran && !xss3.scripts, JSON.stringify(xss3));

  // No secrets in delivered HTML.
  const html = await (await fetch(`${BASE}/`)).text();
  const secretPattern = /(api[_-]?key|secret|password|private[_-]?key|auth[_-]?token)\s*["']?\s*[:=]/i;
  check("S8", "no secrets/tokens in delivered HTML", !secretPattern.test(html),
    secretPattern.test(html) ? "pattern matched" : "clean");
});

/* ================================================================ S9 */
await step("S9-report", async () => {
  await page.goto(`${BASE}/my-experiments`, { waitUntil: "networkidle0" });
  await waitText(WORKFLOW_NAME);
  const entry = await page.evaluate((n) => {
    const h2 = [...document.querySelectorAll("h2")].find((h) => h.textContent.trim() === n);
    const li = h2?.closest("li");
    if (!li) return null;
    return {
      // .badge CSS uppercases text — compare case-insensitively.
      badge: li.innerText.toLowerCase().includes("validated"),
      href: li.querySelector('a[href^="/report/"]')?.getAttribute("href") ?? null,
    };
  }, WORKFLOW_NAME);
  check("S9", "My Experiments shows the session with validation badge",
    !!entry && entry.badge, JSON.stringify(entry));
  if (!entry?.href) {
    check("S9", "report link exists", false, "no report href");
  } else {
    await page.goto(`${BASE}${entry.href}`, { waitUntil: "networkidle0" });
    await waitText("Virtual Lab Report");
    const report = await page.evaluate(() => {
      const text = document.body.innerText;
      let printRules = 0;
      for (const s of document.styleSheets) {
        try {
          for (const r of s.cssRules) {
            const media = r.media?.mediaText ?? r.conditionText ?? "";
            if (String(media).includes("print")) printRules++;
          }
        } catch {
          /* cross-origin sheet — none expected */
        }
      }
      return {
        hasEquation: text.includes("HCl + NaOH → NaCl + H2O"),
        hasPh: text.includes("7.00"),
        hasEngine: /chem-sim\/\d+\.\d+\.\d+/.test(text),
        hollow: text.includes("No result stored"),
        hasVirtualBanner: text.includes("virtual") || text.includes("Virtual"),
        printRules,
      };
    });
    check("S9", "report shows equation, pH, engine provenance (not hollow)",
      report.hasEquation && report.hasPh && report.hasEngine && !report.hollow && report.hasVirtualBanner,
      JSON.stringify(report));
    check("S9", "print stylesheet rules present", report.printRules > 0, `print rules=${report.printRules}`);
  }
});

/* ================================================================ summary */
const fatalConsole = consoleIssues.filter((i) => i.kind === "pageerror");
const stepFails = results.filter((r) => !r.ok);
const summary = {
  totalChecks: results.length,
  passed: results.filter((r) => r.ok).length,
  failed: stepFails.length,
  consoleIssues,
  performance: perf,
  results,
};
fs.writeFileSync(`${SHOTS}/phase7-audit.json`, JSON.stringify(summary, null, 2));

console.log(`\n================ PHASE 7 AUDIT ================`);
console.log(`Checks: ${summary.passed}/${summary.totalChecks} passed, ${summary.failed} failed`);
console.log(`Console/page errors: ${consoleIssues.length} (pageerrors: ${fatalConsole.length})`);
for (const i of consoleIssues) console.log(`  [${i.kind}] ${i.text} @ ${i.url}`);
for (const f of stepFails) console.log(`  FAILED: [${f.section}] ${f.name} — ${f.detail}`);

await browser.close();
process.exit(summary.failed > 0 || fatalConsole.length > 0 ? 1 : 0);
