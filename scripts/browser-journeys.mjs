/**
 * Real-browser journey test (puppeteer-core + @sparticuz/chromium).
 * Walks the OPEN-ENDED workbench journeys end-to-end in Chromium,
 * capturing console errors, page errors, failed requests and screenshots.
 *
 *   node scripts/browser-journeys.mjs   (needs `next start -p 3100`)
 */
import fs from "node:fs";
import { launchBrowser } from "./browser.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = ".browser-shots";
fs.mkdirSync(SHOTS, { recursive: true });

const issues = [];
let currentStepName = "setup";

const browser = await launchBrowser({ width: 1280, height: 900 });

const page = await browser.newPage();

/** Fresh storage for each journey: clears cookies + web storage so saved
 *  benches/experiments from a previous journey can't leak into this one. */
const resetStorage = async () => {
  const client = await page.createCDPSession().catch(() => null);
  if (!client) return;
  await client.send("Network.clearBrowserCookies").catch(() => {});
  // IndexedDB (saved experiments live under the origin being tested)
  await client
    .send("Storage.clearDataForOrigin", {
      origin: new URL(BASE).origin,
      storageTypes: "local_storage,session_storage,indexeddb",
    })
    .catch(() => {});
  await client.detach().catch(() => {});
};
page.on("console", (m) => {
  if (m.type() === "error") issues.push({ kind: "console", text: m.text(), url: page.url() });
});
page.on("pageerror", (e) =>
  issues.push({ kind: "pageerror", text: String(e?.message ?? e), url: page.url(), step: currentStepName }),
);
page.on("requestfailed", (r) =>
  issues.push({
    kind: "reqfail",
    text: `${r.url()} — ${r.failure()?.errorText}`,
    url: page.url(),
  }),
);

const waitText = (t, timeout = 10000) =>
  page.waitForFunction((txt) => document.body.innerText.includes(txt), { timeout }, t).catch(() => {
    throw new Error(`text ${JSON.stringify(t)} not found within ${timeout}ms`);
  });

const clickButton = (needle) =>
  page.evaluate((n) => {
    const el = [...document.querySelectorAll("button")].find((b) =>
      b.textContent.includes(n),
    );
    if (!el) throw new Error(`button not found: ${n}`);
    el.click();
  }, needle);

const clickTestId = (id) =>
  page.evaluate((i) => {
    const el = document.querySelector(`[data-testid="${i}"]`);
    if (!el) throw new Error(`element not found: ${i}`);
    el.click();
  }, id);

/** Set a React-controlled <select> by option text (or value). */
const selectOption = (testid, optionNeedle) =>
  page.evaluate(
    (tid, needle) => {
      const sel = document.querySelector(`[data-testid="${tid}"]`);
      if (!sel) throw new Error(`select not found: ${tid}`);
      const opt =
        [...sel.options].find((o) => o.value === needle) ??
        [...sel.options].find(
          (o) => o.textContent.includes(needle) || o.value === needle,
        );
      if (!opt) throw new Error(`option not found: ${needle} in ${tid}`);
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        "value",
      ).set;
      setter.call(sel, opt.value);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    },
    testid,
    optionNeedle,
  );

/** Set a React-controlled text/number input via the native value setter. */
const setInput = (testid, value) =>
  page.evaluate(
    (tid, v) => {
      const el = document.querySelector(`[data-testid="${tid}"]`);
      if (!el) throw new Error(`input not found: ${tid}`);
      const proto = el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      setter.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    },
    testid,
    value,
  );

async function step(name, fn) {
  currentStepName = name;
  // Clean storage slate per journey (see resetStorage above).
  await page.goto("about:blank", { waitUntil: "commit" }).catch(() => {});
  await resetStorage();
  try {
    await fn();
    console.log("OK  ", name);
  } catch (e) {
    issues.push({ kind: "step", text: `${name}: ${e.message}` });
    console.log("FAIL", name, "-", e.message);
  }
  await page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {});
}

await step("01-home", async () => {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await waitText("Run real chemistry");
});

await step("02-tutorial-seeds-workbench", async () => {
  await page.goto(`${BASE}/experiments/exp-hcl-naoh`, { waitUntil: "networkidle0" });
  await waitText("Learning objective");
  await clickButton("Start in lab");
  await page.waitForFunction(() => location.pathname === "/lab", { timeout: 10000 });
  // Seeded workbench computes pH from the actual container contents.
  await waitText("pH = 7.00");
  await waitText("validated");
  await waitText("HCl + NaOH");
});

await step("03-open-workbench-flow", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");
  await clickButton("Quick start"); // seeds two labelled beakers
  await waitText("Beaker A");

  // Drag beaker A to a new position (proves draggable equipment).
  const box = await page.evaluate(() => {
    const items = document.querySelectorAll('[data-testid="bench-item-beaker"]');
    const r = items[0].getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + 30, before: getComputedStyle(items[0]).left };
  });
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 40, { steps: 6 });
  await page.mouse.up();
  const after = await page.evaluate(() => {
    const items = document.querySelectorAll('[data-testid="bench-item-beaker"]');
    return getComputedStyle(items[0]).left;
  });
  if (after === box.before) throw new Error(`drag did not move the beaker (left stayed ${after})`);

  // Re-select beaker A (click its SVG).
  await page.evaluate(() => {
    const svgs = document.querySelectorAll('[data-testid="bench-item-beaker"] svg');
    svgs[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });

  // Add 0.1 M HCl 50 mL to A.
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");

  // Select beaker B, add 0.1 M NaOH 50 mL.
  await page.evaluate(() => {
    const svgs = document.querySelectorAll('[data-testid="bench-item-beaker"] svg');
    svgs[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await selectOption("add-chem-select", "naoh");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await waitText("Added Sodium hydroxide");

  // Pour A → B and read the engine's result from B's actual contents.
  await page.evaluate(() => {
    const svgs = document.querySelectorAll('[data-testid="bench-item-beaker"] svg');
    svgs[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await selectOption("transfer-target", "Beaker B");
  await clickTestId("transfer-btn");
  await waitText("Poured");
  // Pour follows the mixture automatically: the receiver becomes active and
  // the live engine result appears without an extra manual selection.
  await waitText("Beaker B");
  await waitText("pH = 7.00");
  await waitText("validated");
});

await step("04-honest-no-reaction", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await selectOption("add-chem-select", "nacl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await waitText("no reaction — properties only");
  await waitText("curated reaction list");
  const hasEquation = await page.evaluate(() =>
    document.body.innerText.includes("→ NaCl"),
  );
  if (hasEquation) throw new Error("a balanced equation was invented for a non-reaction");
});

await step("05-precipitation", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await selectOption("add-chem-select", "agno3");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "nacl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await waitText("White precipitate forms");
  await waitText("0.1433 g");
  await waitText("validated");
});

await step("06-undo-redo-clear", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await clickTestId("palette-test-tube");
  await waitText("Test tube");
  await clickTestId("undo-btn");
  const benchCount = await page.evaluate(
    () => document.querySelectorAll('[data-testid="bench-item-test-tube"]').length,
  );
  if (benchCount !== 0) throw new Error("undo did not remove the test tube from the bench");
  await clickTestId("redo-btn");
  await waitText("Test tube (30 mL)");
  await clickTestId("clear-lab");
  await waitText("The bench is empty");
});

await step("07-save-open-roundtrip", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "30");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");

  const name = `Browser save ${Date.now()}`;
  await clickTestId("save-lab");
  await setInput("save-name", name);
  await clickTestId("save-confirm");
  await waitText("Saved locally");

  await clickTestId("clear-lab");
  await waitText("The bench is empty");

  await clickTestId("open-lab");
  await waitText(name);
  await page.evaluate((n) => {
    const el = [...document.querySelectorAll("button")].find((b) =>
      b.textContent.includes(n),
    );
    if (!el) throw new Error("saved entry not found");
    el.click();
  }, name);
  await waitText("Beaker A");
  await waitText("pH ="); // restored container re-analyzes
});

await step("08-periodic", async () => {
  await page.goto(`${BASE}/periodic-table`, { waitUntil: "networkidle0" });
  await waitText("118 elements");
  const cells = await page.evaluate(
    () => document.querySelectorAll('[role="gridcell"], [role="button"][aria-label]').length,
  );
  if (cells < 100) throw new Error(`only ${cells} element cells rendered`);

  // Roving tabindex (APG grid): exactly ONE cell in the tab order, and
  // arrow keys move focus instead of Tab-ing through all 118 buttons.
  const roving = await page.evaluate(() => {
    const all = [...document.querySelectorAll('[role="gridcell"]')];
    return {
      total: all.length,
      tabbable: all.filter((c) => c.getAttribute("tabindex") === "0").length,
    };
  });
  if (roving.total !== 118 || roving.tabbable !== 1) {
    throw new Error(`roving tabindex broken: ${JSON.stringify(roving)}`);
  }
  const activeZ = () =>
    page.evaluate(() => document.activeElement?.getAttribute("data-el-z") ?? null);
  await page.evaluate(() =>
    document.querySelector('[role="gridcell"][tabindex="0"]')?.focus(),
  );
  if ((await activeZ()) !== "1") throw new Error(`grid should start on H, got z=${await activeZ()}`);
  await page.keyboard.press("ArrowRight"); // H → He (across the row gap)
  if ((await activeZ()) !== "2") throw new Error(`ArrowRight → z=${await activeZ()}, expected He`);
  await page.keyboard.press("ArrowDown"); // He → Ne (same column)
  if ((await activeZ()) !== "10") throw new Error(`ArrowDown → z=${await activeZ()}, expected Ne`);
  await page.keyboard.press("ArrowLeft"); // Ne → F
  if ((await activeZ()) !== "9") throw new Error(`ArrowLeft → z=${await activeZ()}, expected F`);
  await page.keyboard.press("Home"); // start of the row → Li
  if ((await activeZ()) !== "3") throw new Error(`Home → z=${await activeZ()}, expected Li`);
  await page.keyboard.press("Enter"); // activate the focused cell
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-selected="true"]')?.getAttribute("data-el-z") === "3",
    { timeout: 3000 },
  );
  await waitText("Lithium"); // detail panel opened for the focused element
  await page.screenshot({ path: `${SHOTS}/08-periodic-keyboard.png` });
});

await step("09-calculators", async () => {
  await page.goto(`${BASE}/calculators`, { waitUntil: "networkidle0" });
  await clickButton("Calculate");
  await waitText("18.015");
});

await step("10-mobile-workbench", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");
  // Bottom sheets: equipment & chemicals → add a beaker.
  await clickTestId("sheet-palette");
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="palette-beaker"]');
      return el && el.getBoundingClientRect().width > 0;
    },
    { timeout: 5000 },
  );
  await clickTestId("palette-beaker");
  await waitText("Beaker (250 mL)");
  // Properties sheet shows the selected container.
  await clickTestId("sheet-properties");
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="props-title"]');
      return el && el.getBoundingClientRect().width > 0;
    },
    { timeout: 5000 },
  );
  // Add HCl from the properties sheet, then read analysis in its sheet.
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");
  await clickTestId("sheet-analysis");
  await waitText("pH = 1.00"); // 0.0025 mol / 0.025 L = 0.1 M strong acid
  await page.setViewport({ width: 1280, height: 900 });
});

await step("11-locale-persists", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  // Switch to Bangla via the header toggle.
  await page.evaluate(() => {
    const el = [...document.querySelectorAll("button, a")].find((b) =>
      b.textContent.trim() === "বাংলা",
    );
    if (!el) throw new Error("bn toggle not found");
    el.click();
  });
  await page.waitForFunction(() => document.documentElement.lang === "bn", { timeout: 5000 });
  // Reload: locale must survive (persistPreferences → loadPreferences).
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.documentElement.lang === "bn", { timeout: 5000 });
  const bengaliFontReady = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('16px "Noto Sans Bengali Variable"', "বাংলা");
  });
  if (!bengaliFontReady) throw new Error("self-hosted Bengali font did not load");
  const home = await page.evaluate(() => document.body.innerText);
  if (!home.includes("হোম") && !home.includes("ল্যাব")) {
    throw new Error("bn dictionary not applied after reload");
  }
  const bengaliTypography = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily,
    preview: getComputedStyle(document.querySelector(".home-preview-stage-label")).fontFamily,
  }));
  if (!bengaliTypography.body.includes("Noto Sans Bengali Variable") || !bengaliTypography.preview.includes("Noto Sans Bengali Variable")) {
    throw new Error(`Bangla typography fallback missing: ${JSON.stringify(bengaliTypography)}`);
  }
  // Bangla workbench: open /lab and confirm bilingual inline copy renders.
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("পাত্রে রাসায়নিক দিন");
  // Panels (palette, properties, analysis) all render Bangla copy.
  await waitText("যন্ত্রপাতি"); // equipment tab
  await clickTestId("palette-beaker"); // places + auto-selects (bn name via nameBn)
  await waitText("বিকার (২৫০ মিলি)"); // equipment nameBn in the palette card
  await waitText("বৈশিষ্ট্য"); // properties heading
  // Phase-6 overview and analysis tabs each have their own empty-state copy.
  await waitText("এখনো কোনো ফলাফল নেই।"); // overview empty state
  await clickTestId("tab-analysis");
  await waitText("ফলাফল দেখতে এই পাত্রে একটি পদার্থ যোগ করুন।"); // analysis-tab empty state (lab.noResult)
  // back to English for later runs (header toggle shows "EN" / "বাংলা")
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const el = [...document.querySelectorAll("button")].find(
      (b) => b.textContent.trim() === "EN",
    );
    if (!el) throw new Error("EN language toggle not found");
    el.click();
  });
  await page.waitForFunction(() => document.documentElement.lang === "en", { timeout: 5000 });
});

await step("12-tools-measure-heat", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");
  // Beaker with 25 mL water.
  await clickTestId("palette-beaker");
  await waitText("Beaker (250 mL)");
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="bench-item-beaker"] svg')
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await selectOption("add-chem-select", "Water");
  await selectOption("add-mode", "liquid");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("Added Water");

  // Thermometer → live reading of the beaker (25 °C).
  await clickTestId("palette-thermometer");
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="bench-item-thermometer"] svg'),
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="bench-item-thermometer"] svg')
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await selectOption("tool-target", "Beaker (250 mL)");
  const thermo1 = await page.evaluate(
    () => document.querySelector('[data-testid="thermo-reading"]')?.innerText ?? "",
  );
  if (!thermo1.includes("25 °C")) throw new Error(`thermometer reading wrong: "${thermo1}"`);

  // Balance → weighs the beaker contents (25 mL ≈ 25 g, vessel tared).
  await clickTestId("palette-balance");
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="bench-item-balance"] svg'),
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="bench-item-balance"] svg')
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await selectOption("tool-target", "Beaker (250 mL)");
  const weigh = await page.evaluate(
    () => document.querySelector('[data-testid="balance-reading"]')?.innerText ?? "",
  );
  if (!weigh.includes("25 g")) throw new Error(`balance reading wrong: "${weigh}"`);

  // Burner → heats the target; thermometer shows the new temperature.
  await clickTestId("palette-burner");
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="bench-item-burner"] svg'),
    { timeout: 5000 },
  );
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="bench-item-burner"] svg')
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await selectOption("tool-target", "Beaker (250 mL)");
  await clickTestId("heat-target-btn");
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="bench-item-thermometer"] svg')
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  const thermo2 = await page.evaluate(
    () => document.querySelector('[data-testid="thermo-reading"]')?.innerText ?? "",
  );
  if (!thermo2.includes("35 °C")) throw new Error(`post-heat reading wrong: "${thermo2}"`);
});

await step("13-tablet-workbench", async () => {
  await page.setViewport({ width: 768, height: 1024, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  if (overflow > 1) throw new Error(`horizontal overflow: ${overflow}px`);
  // Sheets work at tablet width: place a beaker, add HCl, read pH.
  await clickTestId("sheet-palette");
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="palette-beaker"]');
      return el && el.getBoundingClientRect().width > 0;
    },
    { timeout: 5000 },
  );
  await clickTestId("palette-beaker");
  await waitText("Beaker (250 mL)");
  await clickTestId("sheet-properties");
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-testid="props-title"]');
      return el && el.getBoundingClientRect().width > 0;
    },
    { timeout: 5000 },
  );
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");
  await clickTestId("sheet-analysis");
  await waitText("pH = 1.00"); // 0.0025 mol / 0.025 L = 0.1 M
  await page.setViewport({ width: 1280, height: 900 });
});

await step("14-rule-engine-precipitation", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  // Phase-1 rule engine: KI + Pb(NO3)2 → yellow PbI2 (pair not curated).
  await selectOption("add-chem-select", "ki");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "pbno32");
  // Selecting a solid chemical auto-switches the mode — put it back.
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await waitText("Yellow precipitate forms");
  await waitText("PbI2");
  await waitText("validated");
});

await step("15-not-modeled-alkali-metal", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  // Sodium metal (0.115 g ≈ 5 mmol) + HCl solution → explicit not-modeled.
  await selectOption("add-chem-select", "na");
  await selectOption("add-mode", "solid");
  await setInput("solid-value", "0.115");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("not modeled");
  await waitText("Alkali-metal chemistry is not modeled");
});

await step("16-kitchen-sink-bench", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");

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

  // Beaker A — acid + base → neutral salt (rule engine / curated).
  await selectVessel("bench-item-beaker", 0);
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "naoh");
  await selectOption("add-mode", "solution"); // solid chemical auto-switched the mode
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await waitText("HCl + NaOH → NaCl + H2O");
  await waitText("pH = 7.00");
  await waitText("validated");

  // Beaker B — carbonate + acid → CO2 gas.
  await selectVessel("bench-item-beaker", 1);
  await selectOption("add-chem-select", "na2co3");
  await selectOption("add-mode", "solution"); // solid chemical auto-switched the mode
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "20");
  await clickTestId("add-substance");
  await waitText("Na2CO3 + 2HCl → 2NaCl + H2O + CO2");
  await waitText("CO₂");
  await waitText("validated");

  // Phase-3 visual: bubble count comes from the engine's gas moles.
  const bubbleCount = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="vessel-bubbles"]');
    return el ? Number(el.getAttribute("data-bubble-count")) : 0;
  });
  if (bubbleCount < 3) {
    throw new Error(`expected engine-driven bubbles on beaker B, got ${bubbleCount}`);
  }

  // Test tube — metal + acid → H2 with a temperature rise.
  await clickTestId("palette-test-tube");
  await waitText("Test tube");
  await selectVessel("bench-item-test-tube", 0);
  await selectOption("add-chem-select", "zn");
  await selectOption("add-mode", "solid");
  await setInput("solid-value", "0.13");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("Zn + 2HCl → ZnCl2 + H2");
  await waitText("validated");

  // Isolation: beaker A's analysis reports only ITS mixture.
  await selectVessel("bench-item-beaker", 0);
  await waitText("HCl + NaOH → NaCl + H2O");
  const aText = await page.evaluate(
    () => document.querySelector('[data-testid="analysis-panel"]')?.innerText ?? "",
  );
  // Phase-3 visual: pH strip marker position = engine pH (7 → centre).
  const phStrip = await page.evaluate(
    () => document.querySelector('[data-testid="ph-strip"]')?.getAttribute("data-ph") ?? null,
  );
  if (phStrip !== "7") throw new Error(`pH strip missing or wrong: ${phStrip}`);
  if (aText.includes("Na2CO3")) {
    throw new Error(`beaker A analysis leaks another vessel's chemistry: ${aText.slice(0, 300)}`);
  }
  if (aText.includes("Zn + 2HCl")) {
    throw new Error(`beaker A analysis leaks the test tube's chemistry: ${aText.slice(0, 300)}`);
  }
});


const selectVesselAt = (testid, index) =>
  page.evaluate(
    (tid, i) => {
      const svgs = document.querySelectorAll(`[data-testid="${tid}"] svg`);
      if (!svgs[i]) throw new Error(`vessel ${tid}[${i}] not found`);
      svgs[i].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    },
    testid,
    index,
  );

const readVesselTemp = (testid) =>
  page.evaluate((tid) => {
    const badge = document.querySelector(`[data-testid="${tid}"] [data-testid="vessel-temp"]`);
    return badge ? Number.parseFloat(badge.textContent) : null;
  }, testid);

await step("17-burner-gradual-heat", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty", 20000);

  // Beaker with water + thermometer baseline.
  await clickTestId("palette-beaker");
  await selectVesselAt("bench-item-beaker", 0);
  await selectOption("add-chem-select", "Water");
  await selectOption("add-mode", "liquid");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("Added Water");

  await clickTestId("palette-thermometer");
  await selectVesselAt("bench-item-thermometer", 0);
  await selectOption("tool-target", "Beaker (250 mL)");
  let reading = await page.evaluate(
    () => document.querySelector('[data-testid="thermo-reading"]')?.innerText ?? "",
  );
  if (!reading.includes("25 °C")) throw new Error(`baseline reading: "${reading}"`);

  // Stirring plain water: nothing to dissolve, the liquid is homogeneous.
  await clickTestId("palette-stirrer");
  await selectVesselAt("bench-item-stirrer", 0);
  await selectOption("tool-target", "Beaker (250 mL)");
  await clickTestId("stir-btn");
  await waitText("homogeneous");

  // Continuous burner heat: +1 °C / 0.4 s until we stop it.
  await clickTestId("palette-burner");
  await selectVesselAt("bench-item-burner", 0);
  await selectOption("tool-target", "Beaker (250 mL)");
  await clickTestId("heat-on-btn");
  await waitText("Heating:", 20000);
  await page.waitForFunction(
    () => {
      const badge = document.querySelector('[data-testid="bench-item-beaker"] [data-testid="vessel-temp"]');
      return !!badge && Number.parseFloat(badge.textContent) >= 26;
    },
    { timeout: 15000 },
  );
  await clickTestId("heat-off-btn");
  await waitText("Heat continuously");

  const heated = await readVesselTemp("bench-item-beaker");
  if (heated === null || heated < 26) throw new Error(`beaker did not heat: ${heated}`);

  // Engine recompute: the analysis chip reports the SAME temperature.
  await selectVesselAt("bench-item-beaker", 0);
  await waitText(`T = ${heated} °C`);
});

await step("18-evaporation-crystallise", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");

  // Evaporating dish with near-saturated NaCl (6 M × 20 mL = 0.12 mol ≈ 7.01 g;
  // solubility 36 g/100 mL → saturation at 7.2 g in 20 mL).
  await clickTestId("palette-evaporating-dish");
  await selectVesselAt("bench-item-evaporating-dish", 0);
  await selectOption("add-chem-select", "nacl");
  await selectOption("add-mode", "solution"); // salt auto-switched the mode
  await setInput("conc-value", "6");
  await setInput("volume-value", "20");
  await clickTestId("add-substance");
  await waitText("Added Sodium chloride");

  // Heat five times (+10 °C each):25 → 75 °C, water boils off 2 mL per step.
  for (let i = 0; i < 5; i++) await clickTestId("heat-btn");
  await waitText("V = 10 mL");
  await waitText("T = 75 °C");

  // Crystals: engine solubility → solid mass on the bench (36 g/100 mL ×10 =3.6 g
  // stays dissolved of7.01 g total → ≈3.41 g crystals).
  const crystals = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="bench-item-evaporating-dish"] [data-testid="vessel-solids"]');
    return el ? Number(el.getAttribute("data-mass-g")) : 0;
  });
  if (!(crystals >= 3.4 && crystals <= 3.5)) {
    throw new Error(`expected ≈3.41 g crystals from solubility math, got ${crystals}`);
  }
  // Evaporation is bench physics, not a reaction: honest no-reaction analysis.
  await waitText("no reaction — properties only");
});

await step("19-filtration-residue", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");

  // Beaker A: AgNO3 + NaCl → AgCl precipitate (engine).
  await selectVesselAt("bench-item-beaker", 0);
  await selectOption("add-chem-select", "agno3");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "nacl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await waitText("AgCl");

  // Funnel: filter A → B.
  await clickTestId("palette-funnel");
  await selectVesselAt("bench-item-funnel", 0);
  await selectOption("filter-source", "Beaker A");
  await selectOption("filter-target", "Beaker B");
  await clickTestId("filter-btn");
  await waitText("0.143 g of undissolved solid stayed behind");

  // Source keeps the precipitate; liquid is gone.
  await selectVesselAt("bench-item-beaker", 0);
  await waitText("solid formed by a reaction");
  await waitText("V = 0 mL");
  const srcSolid = await page.evaluate(() => {
    const svg = document.querySelectorAll('[data-testid="bench-item-beaker"] svg')[0];
    const el = svg?.querySelector('[data-testid="vessel-solids"]');
    return el ? el.getAttribute("data-mass-g") : null;
  });
  if (srcSolid !== "0.1433") throw new Error(`mass of the solid in the source: ${srcSolid}`);

  // Receiving vessel: clear filtrate — no precipitate, ions deducted.
  await selectVesselAt("bench-item-beaker", 1);
  await waitText("V = 20 mL");
  await waitText("no reaction — properties only");
  const dst = await page.evaluate(() => {
    const svg = document.querySelectorAll('[data-testid="bench-item-beaker"] svg')[1];
    return {
      precip: !!svg?.querySelector('[data-testid="precipitate-layer"]'),
      solids: !!svg?.querySelector('[data-testid="vessel-solids"]'),
    };
  });
  if (dst.precip || dst.solids) throw new Error(`filtrate not clear: ${JSON.stringify(dst)}`);
});

await step("20-titration-curve", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");

  // Flask:25 mL of0.1 M HCl (0.0025 mol). Burette:50 mL of0.1 M NaOH.
  await clickTestId("palette-conical-flask");
  await selectVesselAt("bench-item-conical-flask", 0);
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "25");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");

  await clickTestId("palette-burette");
  await selectVesselAt("bench-item-burette", 0);
  await selectOption("add-chem-select", "naoh");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await waitText("Added Sodium hydroxide");

  // Deliver:4 ×5 mL +6 ×1 mL =26 mL (equivalence at25 mL).
  await selectOption("titration-target", "Conical flask");
  for (let i = 0; i < 4; i++) await clickTestId("deliver-5");
  await waitText("Delivered 5 mL");
  for (let i = 0; i < 6; i++) await clickTestId("deliver-1");
  await waitText("Delivered 1 mL");

  // Flask analysis: engine-pH curve + endpoint.
  await selectVesselAt("bench-item-conical-flask", 0);
  await waitText("Titration curve (engine pH)");
  await waitText("Endpoint ≈ 25 mL");
  const curve = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="titration-curve"]');
    const ep = document.querySelector('[data-testid="titration-endpoint"]');
    return {
      points: Number(c?.getAttribute("data-points") ?? 0),
      endpoint: ep?.getAttribute("data-endpoint-ml") ?? null,
    };
  });
  if (curve.points < 10) throw new Error(`too few curve points: ${curve.points}`);
  if (curve.endpoint !== "25") throw new Error(`endpoint not25 mL: ${curve.endpoint}`);
});

await step("21-dropper-draw-dispense", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");

  // Beaker with50 mL water.
  await clickTestId("palette-beaker");
  await selectVesselAt("bench-item-beaker", 0);
  await selectOption("add-chem-select", "Water");
  await selectOption("add-mode", "liquid");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await waitText("Added Water");

  // Place the dropper first (transfer needs a receiving container).
  await clickTestId("palette-dropper");
  await page.waitForFunction(
    () => !!document.querySelector('[data-testid="bench-item-dropper"] svg'),
    { timeout: 5000 },
  );

  // Draw: pour FROM beaker INTO dropper (capacity10 mL → exactly10 moved).
  await selectVesselAt("bench-item-beaker", 0);
  await selectOption("transfer-target", "Dropper");
  await clickTestId("transfer-btn");
  await waitText("Poured 10 mL");
  await selectVesselAt("bench-item-dropper", 0);
  await waitText("V = 10 mL");

  // Dispense: pour FROM dropper INTO a test tube.
  await clickTestId("palette-test-tube");
  await selectVesselAt("bench-item-dropper", 0);
  await selectOption("transfer-target", "Test tube");
  await clickTestId("transfer-btn");
  await waitText("Poured 10 mL");

  await selectVesselAt("bench-item-test-tube", 0);
  await waitText("V = 10 mL");
  await selectVesselAt("bench-item-dropper", 0);
  await waitText("V = 0 mL");
});

await step("22-palette-categories-why", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");

  // Place the beaker first (the Chemicals tab hides the equipment palette).
  await clickTestId("palette-beaker");

  // Chemicals tab → new Phase-5 category chips.
  await clickButton("Chemicals");
  await page.waitForSelector('[data-testid="chem-search"]', { timeout: 5000 });

  await clickTestId("cat-oxide");
  await page.waitForFunction(
    () =>
      !!document.querySelector('[data-testid="chem-co2"]') &&
      !!document.querySelector('[data-testid="chem-cao"]') &&
      !!document.querySelector('[data-testid="chem-sio2"]') &&
      !document.querySelector('[data-testid="chem-hcl"]'),
    { timeout: 5000 },
  );

  await clickTestId("cat-organic");
  await page.waitForFunction(
    () =>
      !!document.querySelector('[data-testid="chem-glucose"]') &&
      !!document.querySelector('[data-testid="chem-sucrose"]') &&
      !!document.querySelector('[data-testid="chem-urea"]') &&
      !document.querySelector('[data-testid="chem-nacl"]'),
    { timeout: 5000 },
  );

  await clickTestId("cat-all");
  await page.waitForSelector('[data-testid="chem-hcl"]', { timeout: 5000 });

  // Why-block: HCl + NaOH → bilingual explanation naming the curated source.
  await page.evaluate(() => {
    document
      .querySelector('[data-testid="bench-item-beaker"] svg')
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await selectOption("add-chem-select", "hcl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await selectOption("add-chem-select", "naoh");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "0.1");
  await setInput("volume-value", "10");
  await clickTestId("add-substance");
  await waitText("HCl + NaOH → NaCl + H2O");

  // Phase-6 panel: why-block + particles live in the Analysis tab.
  await clickTestId("tab-analysis");
  await page.waitForSelector('[data-testid="analysis-why"]', { timeout: 5000 });
  const whyText = await page.evaluate(
    () => document.querySelector('[data-testid="analysis-why"]')?.innerText ?? "",
  );
  if (!whyText.includes("Why this happened")) {
    throw new Error(`why heading missing: ${whyText.slice(0, 200)}`);
  }
  if (!whyText.includes("curated reaction list")) {
    throw new Error(`why source missing: ${whyText.slice(0, 200)}`);
  }
});

await step("23-carbonate-seed-particles", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/experiments/exp-na2co3-hcl`, { waitUntil: "networkidle0" });
  await waitText("Carbonate + acid");
  await clickButton("Start in lab");
  await page.waitForFunction(() => location.pathname === "/lab", { timeout: 10000 });
  await waitText("Na2CO3 + 2HCl → 2NaCl + H2O + CO2");
  await clickTestId("tab-analysis");
  await page.waitForSelector('[data-testid="particle-view"]', { timeout: 5000 });
  await page.evaluate(() =>
    document.querySelector('[data-testid="particle-view"]')?.scrollIntoView({ block: "center" }),
  );
  const particleSummary = await page.evaluate(() => {
    const view = document.querySelector('[data-testid="particle-view"]');
    const row = [...document.querySelectorAll('[data-testid="particle-species"]')]
      .find((el) => el.textContent.includes("CO2"));
    return {
      note: view?.innerText ?? "",
      phase: row?.getAttribute("data-phase"),
      dots: row?.getAttribute("data-dots"),
    };
  });
  if (!particleSummary.note.includes("One dot ≈ scaled engine moles")) {
    throw new Error(`schematic honesty note missing: ${particleSummary.note.slice(0, 220)}`);
  }
  if (particleSummary.phase !== "g" || particleSummary.dots !== "10") {
    throw new Error(`engine-pinned CO2 row mismatch: ${JSON.stringify(particleSummary)}`);
  }
  await page.screenshot({ path: `${SHOTS}/23-carbonate-particles-en.png` });

  // The same schematic note switches to authored Bangla through L().
  await page.evaluate(() => {
    const toggle = [...document.querySelectorAll("button, a")].find(
      (el) => el.textContent.trim() === "বাংলা",
    );
    if (!toggle) throw new Error("Bangla locale toggle not found on the workbench");
    toggle.click();
  });
  await page.waitForFunction(() => document.documentElement.lang === "bn", { timeout: 5000 });
  const banglaNote = await page.$eval(
    '[data-testid="particle-view"]',
    (el) => el.innerText,
  );
  if (!banglaNote.includes("একটি বিন্দু ≈ স্কেল করা ইঞ্জিন মোল")) {
    throw new Error(`Bangla particle note missing: ${banglaNote.slice(0, 220)}`);
  }
  const banglaGasRow = await page.$$eval('[data-testid="particle-species"]', (rows) =>
    rows.find((row) => row.textContent.includes("CO2"))?.textContent ?? "",
  );
  if (!banglaGasRow.includes("গ্যাস")) {
    throw new Error(`Bangla gas phase label missing: ${banglaGasRow}`);
  }
  // Restore English so later browser journeys can use their English labels.
  await page.evaluate(() => {
    const toggle = [...document.querySelectorAll("button, a")].find(
      (el) => el.textContent.trim() === "EN",
    );
    if (!toggle) throw new Error("English locale toggle not found");
    toggle.click();
  });
  await page.waitForFunction(() => document.documentElement.lang === "en", { timeout: 5000 });
});

await step("24-try-reaction-pour-result", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickTestId("try-reaction");
  await waitText("Beaker A");
  await waitText("Mix reactants");
  await waitText("Step 1/3");
  await waitText("Two beakers are ready");
  await clickTestId("guide-desktop-next");
  await waitText("Step 2/3");
  const mixActionReady = await page.$eval('[data-testid="transfer-btn"]', (button) =>
    !button.disabled && button.getBoundingClientRect().height > 0,
  );
  if (!mixActionReady) throw new Error("seeded reaction did not expose an enabled pour action");
  await clickTestId("transfer-btn");
  await waitText("Step 3/3");
  await waitText("pH = 7.00");
  await waitText("validated");
  await waitText("HCl + NaOH → NaCl + H2O");
  const selectedTitle = await page.$eval('[data-testid="props-title"]', (el) => el.textContent);
  if (selectedTitle !== "Beaker B") {
    throw new Error(`pour did not follow the mixture to Beaker B: ${selectedTitle}`);
  }
});

await step("25-desktop-chemical-panel-stays-in-grid", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await clickButton("Chemicals");
  await clickTestId("chem-hcl");
  await page.waitForFunction(
    () => document.querySelector('[data-testid="add-chem-select"]')?.value === "hcl",
    { timeout: 5000 },
  );
  const layout = await page.evaluate(() => {
    const properties = document.querySelector('[data-testid="properties-column"]');
    const bench = document.querySelector('[data-testid="lab-bench"]');
    return {
      position: properties ? getComputedStyle(properties).position : "missing",
      propertiesLeft: properties?.getBoundingClientRect().left ?? -1,
      benchRight: bench?.getBoundingClientRect().right ?? -1,
    };
  });
  if (layout.position === "fixed" || layout.propertiesLeft < layout.benchRight - 4) {
    throw new Error(`desktop properties panel became an overlay: ${JSON.stringify(layout)}`);
  }
});

await step("26-direct-bench-pour-mobile", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickTestId("try-reaction");
  await waitText("GUIDED EXPERIMENT");
  await waitText("Step 1/3");
  await waitText("Two beakers are ready");
  await clickTestId("guide-next");
  await waitText("Step 2/3");
  await clickTestId("guide-open-controls");
  await waitText("Mix reactants");
  await clickTestId("begin-bench-pour");
  await waitText("Tap the receiving vessel");
  const target = await page.$$eval('[data-testid="bench-item-beaker"]', (items) => {
    const rect = items[1].getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + 50 };
  });
  await page.touchscreen.tap(target.x, target.y);
  await waitText("pH = 7.00");
  await waitText("Step 3/3");
  await waitText("validated");
  const title = await page.$eval('[data-testid="props-title"]', (el) => el.textContent);
  if (title !== "Beaker B") throw new Error(`bench pour did not select destination: ${title}`);
  await page.waitForSelector('[data-testid="close-analysis-sheet"]', { timeout: 5000 });
  await page.screenshot({ path: `${SHOTS}/26-mobile-pour-result.png` });
  await clickTestId("close-analysis-sheet");
  await page.waitForFunction(
    () => getComputedStyle(document.querySelector('[data-testid="analysis-wrap"]')).display === "none",
    { timeout: 5000 },
  );
  await page.setViewport({ width: 1280, height: 900 });
});

await step("27-polished-empty-state-and-navigation", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");
  const navIsClean = await page.$eval("header nav", (nav) => {
    const links = [...nav.querySelectorAll("a")];
    const bounds = links.map((link) => link.getBoundingClientRect());
    return (
      !nav.scrollWidth || nav.scrollWidth <= nav.clientWidth + 2
    ) && links.every((link, i) => getComputedStyle(link).whiteSpace === "nowrap" && bounds[i].height <= 42);
  });
  if (!navIsClean) throw new Error("desktop navigation wraps or overflows");
  await clickButton("Explore");
  await waitText("Scientific Calculators");
  await clickTestId("empty-try-reaction");
  await waitText("Beaker A");
  await waitText("Beaker B");
});

await step("28-calculator-guidance-tabs", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/calculators`, { waitUntil: "networkidle0" });
  await waitText("Scientific Calculators");
  await waitText("M = Σ nᵢAᵣᵢ");
  await clickTestId("calc-tab-molarity");
  await waitText("C = n / V");
  await waitText("The calculator converts mL to L");
  await clickTestId("calc-tab-gas");
  await waitText("PV = nRT");
  const selected = await page.$eval('[data-testid="calc-tab-gas"]', (tab) => tab.getAttribute("aria-selected"));
  if (selected !== "true") throw new Error("active calculator tab was not announced");
});

await step("29-mobile-calculator-layout", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/calculators`, { waitUntil: "networkidle0" });
  await waitText("Scientific Calculators");
  const layout = await page.evaluate(() => {
    const tabs = document.querySelector(".calc-tablist");
    const grid = document.querySelector(".calc-workspace-grid");
    return {
      viewportWidth: window.innerWidth,
      pageWidth: document.documentElement.scrollWidth,
      tabClientWidth: tabs?.clientWidth ?? 0,
      tabScrollWidth: tabs?.scrollWidth ?? 0,
      gridColumns: grid ? getComputedStyle(grid).gridTemplateColumns.split(" ").length : 0,
    };
  });
  if (layout.pageWidth > layout.viewportWidth + 1) {
    throw new Error(`mobile calculator page overflows horizontally: ${JSON.stringify(layout)}`);
  }
  if (layout.tabScrollWidth <= layout.tabClientWidth || layout.gridColumns !== 1) {
    throw new Error(`mobile calculator controls did not adapt: ${JSON.stringify(layout)}`);
  }
});

await step("30-mobile-experiment-opens-results", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/experiments`, { waitUntil: "networkidle0" });
  await waitText("Seven guided seeds");
  await clickButton("Start in lab");
  await page.waitForFunction(() => location.pathname === "/lab", { timeout: 10000 });
  await waitText("pH = 7.00");
  await waitText("GUIDED EXPERIMENT");
  await page.waitForSelector('[data-testid="guided-experiment-guide"]');
  const mobileEntry = await page.$eval('[data-testid="analysis-wrap"]', (panel) => {
    const guide = panel.querySelector('[data-testid="guided-experiment-guide"]');
    const readout = panel.querySelector('[data-testid="analysis-ph"]');
    const visibleInViewport = (element) => {
      if (!element) return false;
      const rect = element.getBoundingClientRect();
      return getComputedStyle(element).display !== "none" && rect.top < innerHeight && rect.bottom > 0;
    };
    return {
      panelOpen: getComputedStyle(panel).display !== "none" && panel.getBoundingClientRect().height > 0,
      guideVisible: visibleInViewport(guide),
      guideText: guide?.innerText ?? "",
      resultVisible: visibleInViewport(readout),
    };
  });
  if (!mobileEntry.panelOpen || !mobileEntry.guideVisible || !mobileEntry.resultVisible) {
    throw new Error(`mobile entry must show the guide and live result together: ${JSON.stringify(mobileEntry)}`);
  }
  if (!mobileEntry.guideText.includes("Place the beaker")) {
    throw new Error(`selected experiment instructions were not loaded: ${mobileEntry.guideText}`);
  }
  const firstStep = await page.$eval(
    '[data-testid="analysis-wrap"] [data-testid="guided-experiment-guide"] [aria-live="polite"]',
    (step) => step.innerText,
  );
  await clickTestId("guide-next");
  const nextStep = await page.$eval(
    '[data-testid="analysis-wrap"] [data-testid="guided-experiment-guide"] [aria-live="polite"]',
    (step) => step.innerText,
  );
  if (firstStep === nextStep) throw new Error("guided experiment did not advance to the next instruction");
  await clickTestId("guide-open-controls");
  await waitText("Add substance");
  await page.waitForSelector('[data-testid="properties-show-guide"]');
  await clickTestId("properties-show-guide");
  const returnedGuide = await page.$eval(
    '[data-testid="analysis-wrap"] [data-testid="guided-experiment-guide"] [aria-live="polite"]',
    (step) => step.innerText,
  );
  if (returnedGuide === firstStep || returnedGuide !== nextStep) {
    throw new Error("guide step did not persist when returning from lab controls");
  }
  await page.screenshot({ path: `${SHOTS}/30-mobile-experiment-opens-results.png` });
});

await step("31-mobile-experiment-detail-starts-guide", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/experiments/exp-hcl-naoh`, { waitUntil: "networkidle0" });
  await waitText("Neutralization: HCl + NaOH");
  await clickButton("Start in lab");
  await page.waitForFunction(() => location.pathname === "/lab", { timeout: 10000 });
  await waitText("pH = 7.00");
  const detailGuide = await page.$eval(
    '[data-testid="analysis-wrap"] [data-testid="guided-experiment-guide"] [aria-live="polite"]',
    (step) => step.innerText,
  );
  if (!detailGuide.includes("Place the beaker")) {
    throw new Error(`experiment detail did not carry its selected guide to the lab: ${detailGuide}`);
  }
});


await step("32-chemical-selection-units", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  // Journey 23 ends in Bangla; this journey drives the English labels.
  const langNow = await page.evaluate(() => document.documentElement.lang);
  if (langNow === "bn") {
    await page.evaluate(() => {
      const el = [...document.querySelectorAll("button")].find(
        (b) => b.textContent.trim() === "EN",
      );
      if (!el) throw new Error("EN language toggle not found");
      el.click();
    });
    await page.waitForFunction(() => document.documentElement.lang === "en", { timeout: 5000 });
  }
  await waitText("The bench is empty");
  await clickButton("Quick start");
  await waitText("Beaker A");
  // Palette pick opens the add form with that chemical preselected.
  await clickButton("Chemicals");
  await clickTestId("chem-hcl");
  const picked = await page.evaluate(
    () => document.querySelector('[data-testid="add-chem-select"]')?.value ?? "",
  );
  if (picked !== "hcl") throw new Error(`palette pick did not preselect HCl (got "${picked}")`);
  // Manual dropdown change must stick (no snap-back to the palette pick).
  await selectOption("add-chem-select", "naoh");
  const manual = await page.evaluate(
    () => document.querySelector('[data-testid="add-chem-select"]')?.value ?? "",
  );
  if (manual !== "naoh") throw new Error(`manual chemical change snapped back (got "${manual}")`);
  // Recorded properties are shown while choosing.
  await waitText("NaOH");
  // A metal offers only the solid mode; add it by mass and read the totals line.
  await selectOption("add-chem-select", "zn");
  const modeCount = await page.evaluate(
    () => document.querySelector('[data-testid="add-mode"]')?.options.length ?? 0,
  );
  if (modeCount !== 1) throw new Error(`Zn should offer exactly one mode, got ${modeCount}`);
  await setInput("solid-value", "0.13");
  await clickTestId("add-substance");
  await waitText("Added Zinc");
  await waitText("Totals:");
  // A mass in kilograms used to bring the page down.
  await selectOption("solid-unit", "kg");
  await setInput("solid-value", "0.001");
  await clickTestId("add-substance");
  await waitText("(1.13 g)");
  // Concentration/volume unit choices: 100 mM x 0.05 L = 0.1 M x 50 mL.
  await selectOption("add-chem-select", "hcl");
  await selectOption("conc-unit", "mM");
  await setInput("conc-value", "100");
  await selectOption("sol-volume-unit", "L");
  await setInput("volume-value", "0.05");
  await clickTestId("add-substance");
  await waitText("Added Hydrochloric acid");
  await waitText("pH =");
});

await step("33-chemical-explorer-filter", async () => {
  await page.goto(`${BASE}/chemicals`, { waitUntil: "networkidle0" });
  await waitText("Chemical Explorer");
  await clickTestId("chemicals-cat-salt");
  await waitText("Sodium chloride");
  await waitText("2.17"); // recorded density badge in the list (CSS-uppercased unit)
  // Opening a record shows density + category + safety detail.
  // Let hydration settle so the click lands on the hydrated button.
  await page.waitForFunction(
    () => document.querySelector('[data-testid="chemicals-cat-salt"]') !== null,
    { timeout: 5000 },
  );
  await new Promise((r) => setTimeout(r, 1200));
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")];
    const hit = btns.find((b) => b.textContent.includes("NaCl") && b.textContent.includes("Sodium chloride"));
    if (!hit) throw new Error("NaCl record button not found");
    hit.click();
  });
  await waitText("Density");
  await waitText("Category");
});

/** Text of one element, by test id. */
const textOf = (testid) =>
  page.evaluate((tid) => document.querySelector(`[data-testid="${tid}"]`)?.innerText ?? "", testid);

const expectText = async (testid, needle) => {
  const text = await textOf(testid);
  if (!text.includes(needle)) throw new Error(`${testid}: expected "${needle}", got "${text}"`);
};

/** The language choice is remembered between pages, so set it explicitly. */
const useLanguage = async (lang) => {
  await page.evaluate((label) => {
    [...document.querySelectorAll("button, a")].find((el) => el.textContent.trim() === label).click();
  }, lang === "bn" ? "বাংলা" : "EN");
  await page.waitForFunction((l) => document.documentElement.lang === l, { timeout: 5000 }, lang);
};

await step("34-two-containers-combined", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await useLanguage("en");
  await clickButton("Quick start");
  await waitText("Beaker A");

  // Beaker A: 50 mL of 1 M salt solution, left at 25 °C.
  await selectVesselAt("bench-item-beaker", 0);
  await selectOption("add-chem-select", "nacl");
  await selectOption("add-mode", "solution");
  await setInput("conc-value", "1");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await expectText("props-info", "Added Sodium chloride (50 mL of 1 M solution) to Beaker A.");

  // Beaker B: 100 mL of water, warmed to 70 °C.
  await selectVesselAt("bench-item-beaker", 1);
  await selectOption("add-chem-select", "h2o");
  await setInput("volume-value", "100");
  await clickTestId("add-substance");
  await setInput("temp-input", "70");
  await clickTestId("temp-apply");
  await expectText("props-info", "Set Beaker B to 70 °C.");

  // Combine A into B: the receiving container is shown with the balanced result.
  await selectVesselAt("bench-item-beaker", 0);
  await clickTestId("combine-btn");
  await expectText("props-title", "Beaker B");
  await expectText("props-info", "Combined Beaker A into Beaker B, now 150 mL, 55 °C.");
  await expectText("props-state", "152.922 g");
  await expectText("mix-state", "Not stirred yet");
  await clickTestId("stir-here-btn");
  await expectText("mix-state", "evenly mixed");
  await page.screenshot({ path: `${SHOTS}/34-combined.png` });

  // The result line sits outside the scroll area, so it is on screen without scrolling.
  const visible = await page.evaluate(() => {
    const r = document.querySelector('[data-testid="props-info"]').getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  });
  if (!visible) throw new Error("the result of the operation is off screen");

  // Undo brings both containers back.
  await clickTestId("undo-btn");
  await clickTestId("undo-btn");
  await expectText("props-state", "100 / 250 mL");
  await selectVesselAt("bench-item-beaker", 0);
  await expectText("props-state", "50 / 250 mL");
});

await step("35-measure-pour-repeat-empty", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("The bench is empty");
  await clickTestId("palette-beaker");
  await selectOption("add-chem-select", "h2o");
  await setInput("volume-value", "70");
  await clickTestId("add-substance");
  await clickTestId("palette-measuring-cylinder");
  await selectVesselAt("bench-item-beaker", 0);

  // Pour a chosen volume, twice, then hit the limit.
  await setInput("transfer-volume", "30");
  await clickTestId("transfer-btn");
  await expectText("props-title", "Measuring cylinder (100 mL)");
  await expectText("props-info", "Poured 30 mL");
  await clickTestId("repeat-btn");
  await expectText("log-latest", "Poured 30 mL");
  await clickTestId("repeat-btn");
  await expectText("log-error", "Only 10 mL is available to pour.");

  // The cylinder reads what was poured; it cannot be heated.
  await clickTestId("measure-btn");
  await expectText("props-info", "60 ± 0.5 mL");
  await expectText("temp-unsupported", "not heated or cooled");

  // Dissolve a weighed solid, then empty the container.
  await selectVesselAt("bench-item-beaker", 0);
  await selectOption("add-chem-select", "nacl");
  await setInput("solid-value", "5");
  await clickTestId("add-substance");
  await clickTestId("stir-here-btn");
  await expectText("props-info", "3.6 g of Sodium chloride dissolved. 1.4 g of Sodium chloride stayed solid");
  await clickTestId("clear-contents");
  await expectText("props-info", "Emptied Beaker (250 mL) (10 mL, 15 g discarded).");
  await clickTestId("log-toggle");
  await expectText("log-list", "1.");
  await expectText("model-assumptions", "Volumes add up exactly");
});

await step("36-operations-on-a-phone", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickButton("Quick start");
  await waitText("Beaker A");
  await selectVesselAt("bench-item-beaker", 0);
  await clickTestId("sheet-properties");
  await page.waitForSelector('[data-testid="add-chem-select"]', { visible: true, timeout: 5000 });

  /**
   * Reach a control the way a finger does: swipe the panel until the control is
   * on screen, then tap it. (scrollIntoView would also move boxes that touch cannot.)
   */
  const swipe = async (dy) => {
    const y0 = dy < 0 ? 680 : 440;
    const finger = await page.touchscreen.touchStart(195, y0);
    for (let i = 1; i <= 10; i++) {
      await finger.move(195, y0 + (dy * i) / 10);
      await new Promise((r) => setTimeout(r, 16));
    }
    await finger.end();
    await new Promise((r) => setTimeout(r, 300));
  };
  const tap = async (testid) => {
    for (let swipes = 0; swipes < 14; swipes++) {
      const spot = await page.evaluate((tid) => {
        const r = document.querySelector(`[data-testid="${tid}"]`).getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        return { x, y, hit: !!hit?.closest(`[data-testid="${tid}"]`) };
      }, testid);
      if (spot.hit) return page.touchscreen.tap(spot.x, spot.y);
      await swipe(spot.y > 560 ? -160 : 160);
    }
    throw new Error(`${testid} cannot be reached by swiping on a phone`);
  };

  await selectOption("add-chem-select", "h2o");
  await setInput("volume-value", "40");
  await tap("add-substance");
  await expectText("props-info", "Added Water (40 mL)");
  await setInput("transfer-volume", "15");
  await tap("transfer-btn");
  // The analysis of the receiving container opens; its panel has the result.
  await expectText("analysis-panel", "V = 15 mL");
  await tap("close-analysis-sheet");
  await tap("sheet-properties");
  await expectText("props-info", "Poured 15 mL from Beaker A into Beaker B.");
  await tap("props-repeat");
  await expectText("props-state", "30 / 250 mL");
  await page.screenshot({ path: `${SHOTS}/36-phone-panel.png` });

  // Back to Beaker A, by tapping it on the bench.
  await tap("close-properties-sheet");
  const beakerA = await page.$eval('[data-testid="bench-item-beaker"] svg', (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.touchscreen.tap(beakerA.x, beakerA.y);
  await tap("sheet-properties");
  await expectText("props-title", "Beaker A");
  await tap("heat-btn");
  await expectText("props-info", "Heated Beaker A to 35 °C.");
  await tap("combine-btn");
  await expectText("analysis-panel", "V = 40 mL");
  await expectText("analysis-panel", "T = 27.5 °C");
  await tap("close-analysis-sheet");
  await tap("sheet-properties");
  await expectText("props-info", "Combined Beaker A into Beaker B, now 40 mL, 27.5 °C.");
  await tap("clear-contents");
  await expectText("props-info", "Emptied Beaker B");

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  if (overflow > 0) throw new Error(`page scrolls sideways by ${overflow}px`);
});

await step("37-operations-in-bangla", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await useLanguage("bn");
  await clickTestId("palette-beaker");
  await selectOption("add-chem-select", "h2o");
  await setInput("volume-value", "50");
  await clickTestId("add-substance");
  await expectText("props-info", "যোগ করা হয়েছে");
  await clickTestId("palette-beaker");
  await expectText("props-title", "বিকার (২৫০ মিলি) #2");
  await clickTestId("heat-btn"); // empty container: refused, in Bangla
  await expectText("props-error", "পাত্রটি খালি");
  await selectVesselAt("bench-item-beaker", 0);
  await clickTestId("combine-btn");
  await expectText("props-info", "একত্র করা হয়েছে");
  await expectText("log-latest", "একত্র করা হয়েছে");

  // No English sentence may be left in the operation controls.
  const english = await page.evaluate(() => {
    const ids = ["transfer-h", "mix-h", "temp-h", "log-h"];
    return ids
      .map((id) => document.getElementById(id)?.closest("section")?.innerText ?? `missing ${id}`)
      .join("\n")
      .split("\n")
      .filter((line) => /[A-Za-z]{4,}/.test(line));
  });
  if (english.length > 0) throw new Error(`English left in Bangla mode: ${JSON.stringify(english)}`);
  await useLanguage("en");
});

await step("38-side-panel-stays-in-place", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await clickTestId("palette-beaker");
  const footerInSight = () =>
    page.$eval('[data-testid="props-footer"]', (el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight + 1;
    });
  const panelBox = () =>
    page.evaluate(() => {
      const r = document.querySelector('[data-testid="props-title"]').closest(".lab-side-panel").getBoundingClientRect();
      return { x: Math.round(r.x), w: Math.round(r.width) };
    });
  const before = await panelBox();
  // Results and the buttons below them are on screen before and after scrolling down.
  for (const y of [0, 150, 400]) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    if (!(await footerInSight())) throw new Error(`the panel's result line is off screen at scroll ${y}`);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
  const heightBefore = await pageHeight();
  // Picking a chemical fills in the form; the panel must not jump over the bench.
  await clickButton("Chemicals");
  await page.waitForSelector('[data-testid="chem-hcl"]', { timeout: 5000 });
  await clickTestId("chem-hcl");
  await page.waitForFunction(
    () => document.querySelector('[data-testid="add-chem-select"]').value === "hcl",
    { timeout: 5000 },
  );
  const after = await panelBox();
  if (after.x !== before.x || after.w !== before.w) {
    throw new Error(`panel moved: ${JSON.stringify({ before, after })}`);
  }
  // The 68 chemicals scroll inside their own panel.
  const heightAfter = await pageHeight();
  if (heightAfter > heightBefore + 1) {
    throw new Error(`the chemical list stretched the page from ${heightBefore} to ${heightAfter} px`);
  }
});

await step("39-analysis-follows-every-pour", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  const addSolution = async (id, molarity, ml) => {
    await selectOption("add-chem-select", id);
    await selectOption("add-mode", "solution");
    await setInput("conc-value", molarity);
    await setInput("volume-value", ml);
    await clickTestId("add-substance");
  };
  await clickTestId("palette-beaker");
  await addSolution("agno3", "0.1", "50");
  await clickTestId("palette-conical-flask");
  await addSolution("nacl", "0.1", "50");

  // Pour 10 mL of silver nitrate into the salt, twice.
  await selectVesselAt("bench-item-beaker", 0);
  await setInput("transfer-volume", "10");
  await clickTestId("transfer-btn");
  await clickTestId("props-repeat");
  await expectText("props-info", "Poured 10 mL");

  // The overview is about the flask as it is now: 2 mmol AgCl = 0.2866 g.
  await selectVesselAt("bench-item-conical-flask", 0);
  await expectText("result-calculated", "0.2866");
  const layer = await page.$eval(
    '[data-testid="bench-item-conical-flask"] [data-testid="precipitate-layer"]',
    (el) => Number(el.dataset.massG),
  );
  if (layer !== 0.2866) throw new Error(`the bench shows ${layer} g of precipitate, expected 0.2866`);

  // The history has one line per pour, newest first, with the amount readable.
  await clickTestId("tab-history");
  const lines = await page.$$eval('[data-testid^="history-entry-"]', (els) =>
    els.map((el) => ({ text: el.innerText, cut: el.scrollWidth > el.clientWidth })),
  );
  const pours = lines.filter((l) => l.text.includes("precipitate"));
  if (pours.length !== 2 || !pours[0].text.includes("0.287 g") || !pours[1].text.includes("0.143 g")) {
    throw new Error(`history does not follow the pours: ${JSON.stringify(lines)}`);
  }
  if (lines.some((l) => l.cut)) throw new Error("a history line is cut off");
  // A line leads back to its container.
  await page.$$eval('[data-testid^="history-entry-"]', (els) => els.at(-1).click());
  await expectText("props-title", "Beaker (250 mL)");
});

await step("40-saved-bangla-on-a-slow-device", async () => {
  // The site header hydrates last. On a slow device the saved language used to
  // arrive first, and React threw the server's header away (error #418).
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await useLanguage("bn");
  const seen = issues.length;
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  for (const path of ["/", "/lab", "/", "/lab", "/", "/lab", "/", "/lab", "/", "/lab"]) {
    await page.goto(`${BASE}${path}`, { waitUntil: "load" });
    await page.waitForFunction(() => document.documentElement.lang === "bn", { timeout: 20000 });
    await page.waitForFunction(
      () => document.querySelector("header")?.innerText.includes("ইউনিভার্সাল"),
      { timeout: 20000 },
    );
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await cdp.detach();
  const errors = issues.slice(seen);
  if (errors.length > 0) {
    throw new Error(`${errors.length} of 10 loads logged an error: ${errors[0].text.slice(0, 90)}`);
  }
  await useLanguage("en");
});

await step("41-vessels-stand-apart-on-every-screen", async () => {
  // Phone, small phone, tablet, small laptop (a narrow bench between two panels), desktop.
  for (const [width, height] of [[390, 844], [320, 640], [820, 1180], [1024, 768], [1440, 900]]) {
    const touch = width < 1000;
    await page.setViewport({ width, height, isMobile: touch, hasTouch: touch });
    await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
    for (const id of ["beaker", "beaker", "conical-flask", "measuring-cylinder", "burette", "test-tube", "beaker", "evaporating-dish"]) {
      await clickTestId(`palette-${id}`);
    }
    const problems = await page.evaluate(() => {
      const bench = document.querySelector('[data-testid="lab-bench"]').getBoundingClientRect();
      const boxes = [...document.querySelectorAll('[data-testid^="bench-item-"]')].map((el) => ({
        name: el.lastElementChild.textContent,
        cut: el.lastElementChild.scrollHeight > el.lastElementChild.clientHeight + 1,
        ...el.getBoundingClientRect().toJSON(),
      }));
      const found = boxes.length === 8 ? [] : [`${boxes.length} vessels`];
      boxes.forEach((a, i) => {
        if (a.cut) found.push(`the name of ${a.name} is cut off`);
        if (a.left < bench.left || a.right > bench.right || a.top < bench.top || a.bottom > bench.bottom) {
          found.push(`${a.name} sticks out of the bench`);
        }
        for (const b of boxes.slice(i + 1)) {
          const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (across > 1 && down > 1) found.push(`${a.name} covers ${b.name}`);
        }
      });
      return found;
    });
    await page.screenshot({ path: `${SHOTS}/41-bench-${width}.png` });
    if (problems.length > 0) throw new Error(`${width}×${height}: ${problems.join("; ")}`);
  }
  await page.setViewport({ width: 1280, height: 900 });
});

await step("42-share-bench-roundtrip", async () => {
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  // This journey drives English labels whatever the previous step left.
  const langNow = await page.evaluate(() => document.documentElement.lang);
  if (langNow === "bn") {
    await page.evaluate(() => {
      const el = [...document.querySelectorAll("button")].find(
        (b) => b.textContent.trim() === "EN",
      );
      if (!el) throw new Error("EN language toggle not found");
      el.click();
    });
    await page.waitForFunction(() => document.documentElement.lang === "en", { timeout: 5000 });
  }
  await clickButton("Quick start");
  await waitText("Beaker A");
  // Copy link encodes the live bench into the URL hash (no account needed).
  await clickTestId("share-lab");
  await page.waitForFunction(() => location.hash.startsWith("#w="), { timeout: 5000 });
  const status = await page.evaluate(
    () => document.querySelector('[data-testid="save-status"]')?.innerText ?? "",
  );
  if (!status.includes("Link copied.") && !status.includes("#w=")) {
    throw new Error(`share status missing: ${JSON.stringify(status)}`);
  }
  const href = await page.evaluate(() => location.href);
  // Simulate a fresh visitor: a fragment-only goto would be same-document
  // (no reload), so leave the route first and open the link for real.
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.goto(href, { waitUntil: "networkidle0" });
  await waitText("Beaker A");
  const restored = await page.evaluate(() => ({
    items: document.querySelectorAll('[data-testid^="bench-item-"]').length,
    hash: location.hash,
  }));
  if (restored.items < 1 || !restored.hash.startsWith("#w=")) {
    throw new Error(`share roundtrip failed: ${JSON.stringify(restored)}`);
  }
  await page.screenshot({ path: `${SHOTS}/42-share-roundtrip.png` });
});

fs.writeFileSync(`${SHOTS}/issues.json`, JSON.stringify(issues, null, 2));
const fatal = issues.filter((i) => i.kind === "pageerror" || i.kind === "step");
console.log(`\nTOTAL ISSUES: ${issues.length} (fatal: ${fatal.length})`);
for (const i of issues) console.log(` [${i.kind}] ${i.text}${i.step ? ` (during ${i.step})` : ""} @ ${i.url ?? "n/a"}`);

await browser.close();
process.exit(fatal.length ? 1 : 0);
