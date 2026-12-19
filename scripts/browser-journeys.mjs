/**
 * Real-browser journey test (puppeteer-core + @sparticuz/chromium).
 * Walks the exact user journeys, capturing console errors, page errors,
 * failed requests, and screenshots at every step.
 *
 *   node scripts/browser-journeys.mjs
 */
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import zlib from "node:zlib";
import { execSync } from "node:child_process";

/**
 * @sparticuz/chromium bundles Amazon Linux NSS libs for serverless hosts;
 * on minimal Linux containers they may be missing system-wide. Extract the
 * bundled copies and prepend them to LD_LIBRARY_PATH when needed.
 */
function ensureChromiumLibs(execPath) {
  let missing = true;
  try {
    const out = execSync(`ldd "${execPath}" 2>/dev/null | grep -c "not found" || true`)
      .toString()
      .trim();
    missing = out !== "0";
  } catch {
    missing = false; // no ldd → not Linux, assume system libs are fine
  }
  if (!missing) return;
  const libDir = "/tmp/uvslab-chromium-libs";
  if (!fs.existsSync(`${libDir}/lib/libnspr4.so`)) {
    fs.mkdirSync(libDir, { recursive: true });
    const tar = zlib.brotliDecompressSync(
      fs.readFileSync(
        new URL("../node_modules/@sparticuz/chromium/bin/al2023.tar.br", import.meta.url),
      ),
    );
    fs.writeFileSync(`${libDir}/al2023.tar`, tar);
    execSync(`tar -xf ${libDir}/al2023.tar -C ${libDir}`);
  }
  process.env.LD_LIBRARY_PATH = [`${libDir}/lib`, process.env.LD_LIBRARY_PATH]
    .filter(Boolean)
    .join(":");
}

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = ".browser-shots";
fs.mkdirSync(SHOTS, { recursive: true });

const issues = [];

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
  if (m.type() === "error") issues.push({ kind: "console", text: m.text(), url: page.url() });
});
page.on("pageerror", (e) =>
  issues.push({ kind: "pageerror", text: String(e?.message ?? e), url: page.url() }),
);
page.on("requestfailed", (r) =>
  issues.push({
    kind: "reqfail",
    text: `${r.url()} — ${r.failure()?.errorText}`,
    url: page.url(),
  }),
);

const waitText = (t) =>
  page.waitForFunction((txt) => document.body.innerText.includes(txt), { timeout: 10000 }, t);

const clickButton = (needle) =>
  page.evaluate((n) => {
    const el = [...document.querySelectorAll("button")].find((b) =>
      b.textContent.includes(n),
    );
    if (!el) throw new Error(`button not found: ${n}`);
    el.click();
  }, needle);

const clickTab = (needle) =>
  page.evaluate((n) => {
    const el = [...document.querySelectorAll('[role="tab"]')].find((b) =>
      b.textContent.includes(n),
    );
    if (!el) throw new Error(`tab not found: ${n}`);
    el.click();
  }, needle);

async function step(name, fn) {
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

await step("02-experiment-detail", async () => {
  await page.goto(`${BASE}/experiments/exp-hcl-naoh`, { waitUntil: "networkidle0" });
  await waitText("Learning objective");
  await clickButton("Start in lab");
  await page.waitForFunction(() => location.pathname === "/lab", { timeout: 10000 });
  await waitText("Virtual Laboratory");
  if (!(await page.evaluate(() => document.body.innerText.includes("Beaker (250 mL)"))))
    throw new Error("bench not prefilled after Start");
});

await step("03-run-to-analysis", async () => {
  await clickButton("Run experiment");
  await waitText("7.00");
});

await step("04-molecules-view", async () => {
  await clickTab("Molecules");
  await waitText("net:");
});

await step("05-analysis-zn", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const sel = [...document.querySelectorAll("select")].find((s) =>
      [...s.options].some((o) => o.value === "exp-zn-hcl"),
    );
    sel.value = "exp-zn-hcl";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitText("Beaker (250 mL)");
  await clickButton("Run experiment");
  await waitText("0.41");
  await waitText("36.3");
});

await step("06-direct-lab-free", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await waitText("Nothing on the bench yet");
});

await step("07-periodic", async () => {
  await page.goto(`${BASE}/periodic-table`, { waitUntil: "networkidle0" });
  await waitText("118 elements");
  const cells = await page.evaluate(
    () => document.querySelectorAll('[role="gridcell"], [role="button"][aria-label]').length,
  );
  if (cells < 100) throw new Error(`only ${cells} element cells rendered`);
});

await step("08-calculators", async () => {
  await page.goto(`${BASE}/calculators`, { waitUntil: "networkidle0" });
  await clickButton("Calculate");
  await waitText("18.015");
});

await step("09-save-and-my-experiments", async () => {
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const sel = [...document.querySelectorAll("select")].find((s) =>
      [...s.options].some((o) => o.value === "exp-agno3-nacl"),
    );
    sel.value = "exp-agno3-nacl";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitText("Run:");
  await clickButton("Save session");
  await waitText("Saved as");
  await page.goto(`${BASE}/my-experiments`, { waitUntil: "networkidle0" });
  await waitText("Open");
  await page.evaluate(() => {
    const el = [...document.querySelectorAll("button")].find(
      (b) => b.textContent.trim() === "Open",
    );
    if (!el) throw new Error("card Open button not found");
    el.click();
  });
  await page.waitForFunction(() => location.pathname === "/lab", { timeout: 10000 });
  await waitText("Opened saved session");
});

await step("10-mobile-lab", async () => {
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const sel = [...document.querySelectorAll("select")].find((s) =>
      [...s.options].some((o) => o.value === "exp-hcl-naoh"),
    );
    sel.value = "exp-hcl-naoh";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await waitText("Beaker (250 mL)");
  await clickButton("Run experiment");
  await waitText("7.00");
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
  const home = await page.evaluate(() => document.body.innerText);
  if (!home.includes("হোম") && !home.includes("ল্যাব")) {
    // fall back: lang attr alone proves prefs reloaded; text proves dictionary switch
    throw new Error("bn dictionary not applied after reload");
  }
});

fs.writeFileSync(`${SHOTS}/issues.json`, JSON.stringify(issues, null, 2));
const fatal = issues.filter((i) => i.kind === "pageerror" || i.kind === "step");
console.log(`\nTOTAL ISSUES: ${issues.length} (fatal: ${fatal.length})`);
for (const i of issues) console.log(` [${i.kind}] ${i.text} @ ${i.url}`);

await browser.close();
process.exit(fatal.length ? 1 : 0);
