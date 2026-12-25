/**
 * The laboratory workflow, carried out the way a learner does it.
 *
 *   node scripts/workflow-e2e.mjs   (needs `next start -p 3100`)
 *
 * Every press goes to the point where the control is actually drawn, with a
 * real mouse (desktop) or finger (phone). Whatever is off screen has to be
 * scrolled to; a control that is covered or cannot be reached fails the test.
 * Runs experiments A–C with quantities worked out by hand, then unsupported
 * and invalid operations, at a laptop and at a phone size.
 */
import fs from "node:fs";
import { launchBrowser } from "./browser.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const SHOTS = ".browser-shots";
fs.mkdirSync(SHOTS, { recursive: true });

const DEVICES = [
  { name: "laptop", viewport: { width: 1366, height: 768 }, phone: false },
  {
    name: "phone",
    viewport: { width: 390, height: 844, isMobile: true, hasTouch: true },
    phone: true,
  },
];

let failures = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const byId = (id) => `[data-testid="${id}"]`;

function check(ok, what) {
  if (!ok) throw new Error(what);
}
function near(actual, expected, tolerance, what) {
  check(
    Math.abs(actual - expected) <= tolerance,
    `${what}: expected ${expected} ± ${tolerance}, got ${actual}`,
  );
}

/** A learner in front of the lab: sees the page, points, scrolls, types. */
class Learner {
  constructor(page, phone) {
    this.page = page;
    this.phone = phone;
  }

  /** Where an element is, and what a press on its centre would really hit. */
  locate(selector, index = 0) {
    return this.page.evaluate(
      (sel, idx) => {
        const visible = [...document.querySelectorAll(sel)].filter(
          (el) => el.getClientRects().length > 0,
        );
        const el = visible[idx];
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y);
        // The nearest thing a person could scroll to bring it into view.
        let box = el.parentElement;
        while (box && box !== document.body) {
          const style = getComputedStyle(box).overflowY;
          if ((style === "auto" || style === "scroll") && box.scrollHeight > box.clientHeight + 1) break;
          box = box.parentElement;
        }
        const b = box && box !== document.body ? box.getBoundingClientRect() : null;
        const area = b
          ? { top: Math.max(0, b.top), bottom: Math.min(innerHeight, b.bottom), x: b.x + b.width / 2 }
          : { top: 0, bottom: innerHeight, x: innerWidth / 2 };
        return {
          x,
          y,
          area,
          hit: !!top && (el === top || el.contains(top)),
          disabled: !!el.disabled,
          covering: top ? `${top.tagName.toLowerCase()}[${top.dataset?.testid ?? top.className}]` : "nothing",
        };
      },
      selector,
      index,
    );
  }

  /** Swipe (phone) or turn the wheel (laptop); positive = towards the end. */
  async scroll(x, y, distance) {
    if (this.phone) {
      // Chromium starts scrolling only after ~15 px of finger travel.
      const travel = distance + Math.sign(distance) * 15;
      const finger = await this.page.touchscreen.touchStart(x, y + travel / 2);
      for (let i = 1; i <= 12; i++) {
        await finger.move(x, y + travel / 2 - (travel * i) / 12);
        await sleep(8);
      }
      await sleep(60); // hold still: no fling
      await finger.end();
    } else {
      await this.page.mouse.move(x, y);
      await this.page.mouse.wheel({ deltaY: distance });
    }
    await sleep(120);
  }

  /** Scroll like a person until the element can be pressed. */
  async reach(selector, index = 0) {
    let at = null;
    for (let i = 0; i < 40; i++) {
      at = await this.locate(selector, index);
      if (at?.hit) {
        // Wait for the list or sheet to come to rest: a tap on something that
        // still glides only stops it.
        await sleep(120);
        const later = await this.locate(selector, index);
        if (later?.hit && Math.abs(later.y - at.y) < 1 && Math.abs(later.x - at.x) < 1) return later;
        continue;
      }
      if (!at) {
        await sleep(100);
        continue;
      }
      const middle = (at.area.top + at.area.bottom) / 2;
      // A finger has to start and end inside the area it scrolls.
      const longest = this.phone ? Math.min(320, at.area.bottom - at.area.top - 40) : 320;
      const distance = Math.max(-longest, Math.min(longest, at.y - middle));
      if (Math.abs(distance) < 4) break;
      await this.scroll(at.area.x, middle, distance);
    }
    throw new Error(
      at ? `cannot reach ${selector}: covered by ${at.covering}` : `${selector} is not on the page`,
    );
  }

  async press(selector, index = 0) {
    const at = await this.reach(selector, index);
    check(!at.disabled, `${selector} is disabled`);
    if (this.phone) await this.page.touchscreen.tap(at.x, at.y);
    else await this.page.mouse.click(at.x, at.y);
    await sleep(80);
  }

  async type(id, value) {
    // Select what is there (Ctrl+A), so typing replaces it.
    await this.press(byId(id));
    await this.page.keyboard.down("Control");
    await this.page.keyboard.press("a");
    await this.page.keyboard.up("Control");
    await this.page.keyboard.type(String(value));
    const now = await this.page.$eval(byId(id), (el) => el.value);
    check(now === String(value), `${id} should read ${value} after typing, but reads ${now}`);
  }

  /** Native dropdown: reach it, then choose by its visible text. */
  async choose(id, text) {
    await this.reach(byId(id));
    const value = await this.page.$eval(
      byId(id),
      (el, t) => [...el.options].find((o) => o.textContent.includes(t))?.value ?? null,
      text,
    );
    check(value !== null, `"${text}" is not offered in ${id}`);
    await this.page.select(byId(id), value);
  }

  /** Is this text readable on screen right now, without scrolling? */
  sees(text, within = "body") {
    return this.page.evaluate(
      (t, sel) => {
        const root = document.querySelector(sel);
        if (!root) return false;
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (!n.parentElement.textContent.includes(t)) continue;
          const r = n.parentElement.getBoundingClientRect();
          const x = r.x + Math.min(r.width / 2, 40);
          const y = r.y + r.height / 2;
          // One pixel or less: text for screen readers only.
          if (r.height <= 1 || r.width <= 1) continue;
          if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) continue;
          const top = document.elementFromPoint(x, y);
          if (top && (n.parentElement.contains(top) || top.contains(n.parentElement))) return true;
        }
        return false;
      },
      text,
      within,
    );
  }
  async waitToSee(text, within) {
    for (let i = 0; i < 30; i++) {
      if (await this.sees(text, within)) return;
      await sleep(100);
    }
    throw new Error(`"${text}" is not visible on screen`);
  }

  /** The reaction equation as drawn (H₂O, phases in small print), fully on screen. */
  async waitToSeeEquation(equation) {
    if (!this.phone) await this.reach(byId("reaction-equation"));
    const plain = (text) =>
      text
        .replace(/[₀-₉]/g, (d) => "₀₁₂₃₄₅₆₇₈₉".indexOf(d))
        .replace(/\((s|l|g|aq)\)|\s/g, "");
    let drawn = null;
    for (let i = 0; i < 30; i++) {
      drawn = await this.page.evaluate((sel) => {
        const row = document.querySelector(`${sel} [aria-hidden="true"]`)?.parentElement;
        if (!row) return null;
        const r = row.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + 20, r.y + r.height / 2);
        return {
          text: row.textContent,
          seen: r.top >= 0 && r.bottom <= innerHeight && !!top && row.contains(top),
        };
      }, byId("reaction-equation"));
      if (drawn?.seen && plain(drawn.text) === plain(equation)) return;
      await sleep(100);
    }
    throw new Error(`"${equation}" is not visible on screen (drawn: ${JSON.stringify(drawn)})`);
  }

  /* ---------------- the lab ---------------- */

  async openLab() {
    await this.page.goto(`${BASE}/lab`, { waitUntil: "networkidle0" });
    await this.waitToSee("The bench is empty");
  }
  async closePanel() {
    const close = '[data-testid^="close-"][data-testid$="-sheet"]';
    if (this.phone && (await this.locate(close))) await this.press(close);
  }
  /** On a phone the panels are sheets; on a laptop they are always there. */
  async openPanel(which) {
    if (!this.phone) return;
    await this.closePanel();
    await this.press(byId(`sheet-${which}`));
    await sleep(250);
  }
  async place(...equipment) {
    await this.openPanel("palette");
    await this.press('[role="tab"]', 0);
    for (const id of equipment) await this.press(byId(`palette-${id}`));
    await this.closePanel();
  }
  async selectVessel(n) {
    await this.closePanel();
    await this.press(`${byId("bench-item-beaker")} button`, n);
  }
  async pick(chemical) {
    await this.openPanel("palette");
    await this.press('[role="tab"]', 1);
    const screens = await this.page.evaluate(
      () => document.documentElement.scrollHeight / document.documentElement.clientHeight,
    );
    check(screens < 3, `the chemical list stretches the page to ${screens.toFixed(1)} screens`);
    await this.press(byId(`chem-${chemical}`));
    await sleep(250);
  }
  async addSolution(chemical, molar, mL) {
    await this.pick(chemical);
    await this.choose("add-mode", "Solution");
    await this.type("conc-value", molar);
    await this.type("volume-value", mL);
    await this.press(byId("add-substance"));
  }
  async addSolid(chemical, grams) {
    await this.pick(chemical);
    await this.choose("add-mode", "Solid");
    await this.type("solid-value", grams);
    await this.press(byId("add-substance"));
  }
  /** Contents as the properties panel sums them up: formula → amounts. */
  async contents() {
    await this.page.waitForSelector(byId("props-state"));
    const totals = await this.page.$$eval(byId("props-totals"), (lines) => lines[0]?.textContent ?? "");
    return Object.fromEntries(
      [...totals.matchAll(/(\S+) ([\d.e-]+) mol \(([\d.e-]+) g\)/g)].map(([, formula, mol, g]) => [
        formula,
        { mol: Number(mol), g: Number(g) },
      ]),
    );
  }
  /** Liquid volume shown for the selected container, in mL. */
  async volume() {
    return parseFloat(await this.page.$eval(`${byId("props-state")} dd`, (el) => el.textContent));
  }
  async pour(into, mL) {
    await this.openPanel("properties");
    await this.choose("transfer-target", into);
    if (mL !== undefined) await this.type("transfer-volume", mL);
    await this.press(byId("transfer-btn"));
    await sleep(400);
    await this.seeResults();
  }
  /** A pour opens the results on a phone; on a laptop they are below the bench. */
  async seeResults() {
    if (!this.phone) await this.reach(byId("tab-overview"));
  }
  resultText() {
    return this.page.$eval(byId("analysis-panel"), (el) => el.innerText);
  }
}

const SECOND = "Beaker (250 mL) #2";
const FIRST = "Beaker (250 mL)";

/** Beaker 1 and beaker 2 each get one reagent, then 1 is poured into 2. */
async function twoBeakers(lab, first, second) {
  await lab.openLab();
  await lab.place("beaker", "beaker");
  await lab.closePanel();
  check((await lab.locate(byId("bench-item-beaker"), 1)) !== null, "two beakers on the bench");
  await lab.selectVessel(0);
  await first();
  await lab.selectVessel(1);
  await second();
  await lab.selectVessel(0);
  await lab.pour(SECOND);
}

const SCENARIOS = {
  "A. HCl + NaOH → NaCl + H2O": async (lab) => {
    // 0.1 M × 50 mL each: 0.005 mol + 0.005 mol, exactly neutral.
    // ΔT = 57.1 kJ/mol × 0.005 mol / (100 g × 4.18 J/g·K) = 0.68 °C.
    await twoBeakers(
      lab,
      async () => {
        await lab.addSolution("hcl", "0.1", "50");
        const c = await lab.contents();
        near(c.HCl.mol, 0.005, 1e-6, "HCl in beaker 1");
      },
      async () => {
        await lab.addSolution("naoh", "0.1", "50");
        const c = await lab.contents();
        check(!c.HCl, "beaker 2 must not hold HCl");
        near(c.NaOH.mol, 0.005, 1e-6, "NaOH in beaker 2");
      },
    );
    if (!lab.phone) await lab.waitToSee("They reacted: HCl + NaOH → NaCl + H2O.", byId("props-footer"));
    await lab.waitToSee("pH = 7.00", byId("analysis-panel"));
    await lab.waitToSeeEquation("HCl + NaOH → NaCl + H2O");
    const text = await lab.resultText();
    check(/validated/.test(text), "result is marked validated");
    check(/T = 25\.7 °C/.test(text), `temperature rises to 25.7 °C: ${text.slice(0, 120)}`);
    const c = await lab.contents();
    check(Object.keys(c).sort().join() === "H2O,NaCl", `only products left: ${Object.keys(c)}`);
    near(c.NaCl.mol, 0.005, 1e-6, "NaCl formed");
    near(await lab.volume(), 100, 0.01, "volume");
  },

  "A2. excess HCl: limiting reagent decides": async (lab) => {
    // 0.010 mol HCl + 0.005 mol NaOH: 0.005 mol HCl left in 150 mL → pH 1.48.
    await twoBeakers(
      lab,
      () => lab.addSolution("hcl", "0.1", "100"),
      () => lab.addSolution("naoh", "0.1", "50"),
    );
    await lab.waitToSee("pH = 1.48", byId("analysis-panel"));
    const c = await lab.contents();
    near(c.HCl.mol, 0.005, 1e-6, "HCl left over");
    near(c.NaCl.mol, 0.005, 1e-6, "NaCl formed");
    check(!c.NaOH, "NaOH is used up");
  },

  "B. HCl + NaHCO3 → NaCl + H2O + CO2": async (lab) => {
    // 0.1 M × 50 mL HCl = 0.005 mol; 1.00 g NaHCO3 = 1/84.007 = 0.011904 mol.
    // HCl limits: 0.005 mol CO2 = 0.122 L at 25 °C, 0.006904 mol NaHCO3 left.
    await twoBeakers(
      lab,
      () => lab.addSolution("hcl", "0.1", "50"),
      () => lab.addSolid("nahco3", "1"),
    );
    await lab.waitToSeeEquation("NaHCO3 + HCl → NaCl + H2O + CO2");
    const text = await lab.resultText();
    check(/CO₂ gas produced\s+0\.005 mol/.test(text), "0.005 mol CO2 in the results");
    check(/0\.122 L/.test(text), "CO2 volume 0.122 L");
    check(/gas bubbles evolve/.test(text), "gas is observed");
    const c = await lab.contents();
    near(c.NaCl.mol, 0.005, 1e-6, "NaCl formed");
    near(c.NaHCO3.mol, 0.006904, 5e-6, "NaHCO3 left over");
    check(!c.HCl, "HCl is used up");
    check(!c.CO2, "CO2 has left the beaker");
    check((await lab.page.$(byId("vessel-bubbles"))) !== null, "bubbles are drawn");
  },

  "C. AgNO3 + NaCl → AgCl + NaNO3": async (lab) => {
    // 0.1 M × 20 mL AgNO3 = 0.002 mol; 0.2 M × 20 mL NaCl = 0.004 mol.
    // AgCl: 0.002 mol × 143.32 g/mol = 0.2866 g; 0.002 mol NaCl left.
    await twoBeakers(
      lab,
      () => lab.addSolution("agno3", "0.1", "20"),
      () => lab.addSolution("nacl", "0.2", "20"),
    );
    await lab.waitToSeeEquation("AgNO3 + NaCl → AgCl(s) + NaNO3");
    const text = await lab.resultText();
    check(/0\.2866 g/.test(text), "AgCl mass 0.2866 g in the results");
    check(/White precipitate forms/.test(text), "white precipitate is observed");
    const c = await lab.contents();
    near(c.AgCl.g, 0.2866, 5e-4, "AgCl in the beaker");
    near(c.NaNO3.mol, 0.002, 1e-6, "NaNO3 formed");
    near(c.NaCl.mol, 0.002, 1e-6, "NaCl left over");
    check(!c.AgNO3, "AgNO3 is used up");
    check((await lab.page.$(byId("precipitate-layer"))) !== null, "the precipitate is drawn");
  },

  "both reagents into one beaker, then undo": async (lab) => {
    await lab.openLab();
    await lab.place("beaker");
    await lab.addSolution("hcl", "0.1", "25");
    await lab.addSolution("naoh", "0.1", "25");
    await lab.waitToSee("They reacted");
    let c = await lab.contents();
    near(c.NaCl.mol, 0.0025, 1e-6, "NaCl after adding both");
    await lab.closePanel();
    await lab.press(byId("undo-btn"));
    await lab.openPanel("properties");
    c = await lab.contents();
    check(Object.keys(c).join() === "HCl", `one undo takes back add and reaction: ${Object.keys(c)}`);
  },

  "pour a measured part by tapping the receiver on the bench": async (lab) => {
    await lab.openLab();
    await lab.place("beaker", "beaker");
    await lab.selectVessel(1);
    await lab.addSolution("naoh", "0.1", "50");
    await lab.selectVessel(0);
    await lab.addSolution("hcl", "0.1", "50");
    if (lab.phone) await lab.openPanel("properties");
    await lab.type("transfer-volume", "20");
    await lab.press(byId("begin-bench-pour"));
    await lab.waitToSee("Tap the receiving vessel to pour");
    await lab.press(`${byId("bench-item-beaker")} button`, 1);
    await sleep(400);
    await lab.seeResults();
    // 0.002 mol HCl meets 0.005 mol NaOH in 70 mL: 0.003 mol left → pH 12.63.
    await lab.waitToSee("pH = 12.63", byId("analysis-panel"));
    const c = await lab.contents();
    near(c.NaOH.mol, 0.003, 1e-6, "NaOH left over");
    near(c.NaCl.mol, 0.002, 1e-6, "NaCl formed");
    near(await lab.volume(), 70, 0.01, "volume");
  },

  "unsupported: copper in nitric acid is explained, not invented": async (lab) => {
    await twoBeakers(
      lab,
      () => lab.addSolution("hno3", "1", "50"),
      () => lab.addSolid("cu", "1"),
    );
    await lab.waitToSee("not modeled", byId("analysis-panel"));
    const text = await lab.resultText();
    check(/Oxidising-acid chemistry is not modeled/.test(text), "the reason is given");
    check(!/balanced equation/i.test(text), "no equation is invented");
    const c = await lab.contents();
    check(Object.keys(c).sort().join() === "Cu,HNO3", `contents untouched: ${Object.keys(c)}`);
  },

  "no reaction: KNO3 + NaCl": async (lab) => {
    await twoBeakers(
      lab,
      () => lab.addSolution("kno3", "0.1", "20"),
      () => lab.addSolution("nacl", "0.1", "20"),
    );
    await lab.waitToSee("no reaction — properties only", byId("analysis-panel"));
    check((await lab.page.$(byId("precipitate-layer"))) === null, "no precipitate is drawn");
    check((await lab.page.$(byId("vessel-bubbles"))) === null, "no bubbles are drawn");
  },

  "invalid entries are refused with a reason": async (lab) => {
    await lab.openLab();
    await lab.place("beaker", "beaker");
    await lab.selectVessel(0);
    await lab.pick("hcl");
    await lab.type("volume-value", "0");
    await lab.press(byId("add-substance"));
    await lab.waitToSee("Volume must be greater than zero.");
    await lab.type("volume-value", "300");
    await lab.press(byId("add-substance"));
    await lab.waitToSee("Not enough space: this needs 300 mL");
    await lab.type("conc-value", "40");
    await lab.type("volume-value", "10");
    await lab.press(byId("add-substance"));
    await lab.waitToSee("The strongest Hydrochloric acid available is 12.1 M.");
    check(Object.keys(await lab.contents()).length === 0, "nothing was added");

    await lab.choose("transfer-target", SECOND);
    await lab.press(byId("transfer-btn"));
    await lab.waitToSee("The source container has no liquid to pour.");
    await lab.addSolution("hcl", "0.1", "50");
    await lab.type("transfer-volume", "60");
    await lab.press(byId("transfer-btn"));
    await lab.waitToSee("Only 50 mL is available to pour.");
    near((await lab.contents()).HCl.mol, 0.005, 1e-6, "nothing was poured");
  },

  "filter the precipitate off": async (lab) => {
    await twoBeakers(
      lab,
      () => lab.addSolution("agno3", "0.1", "10"),
      () => lab.addSolution("nacl", "0.1", "10"),
    );
    await lab.closePanel();
    await lab.place("funnel");
    await lab.press(`${byId("bench-item-funnel")} button`);
    await lab.openPanel("properties");
    await lab.choose("filter-source", SECOND);
    await lab.choose("filter-target", FIRST);
    await lab.press(byId("filter-btn"));
    await lab.waitToSee("0.143 g of undissolved solid stayed behind");
    await lab.selectVessel(0);
    await lab.openPanel("properties");
    const c = await lab.contents();
    check(!c.AgCl, "the filtrate is clear");
    near(c.NaNO3.mol, 0.001, 1e-6, "dissolved NaNO3 passes the filter");
  },

  "several reactions in one mixture": async (lab) => {
    // 0.004 mol HCl takes 0.004 of 0.010 mol NaOH; the other 0.006 mol
    // precipitates 0.003 mol Cu(OH)2 = 0.293 g and leaves 0.002 mol CuSO4.
    await lab.openLab();
    await lab.place("beaker");
    await lab.addSolution("cuso4", "0.1", "50");
    await lab.addSolution("hcl", "0.1", "40");
    await lab.addSolution("naoh", "0.2", "50");
    await lab.waitToSee("They reacted");
    const c = await lab.contents();
    near(c["Cu(OH)2"].g, 0.2927, 5e-4, "Cu(OH)2 in the beaker");
    near(c.CuSO4.mol, 0.002, 1e-6, "CuSO4 left over");
    check(!c.NaOH, "NaOH is used up");
    await lab.openPanel("analysis");
    await lab.reach(byId("further-reactions"));
    const text = await lab.resultText();
    check(/CuSO4 \+ 2NaOH → Cu\(OH\)2\(s\) \+ Na2SO4/.test(text), "the second reaction is shown");
  },

  "titrate acetic acid: buffer, equivalence, excess": async (lab) => {
    // 0.1 M × 20 mL acetic acid = 0.002 mol; 0.1 M NaOH: equivalence at 20 mL.
    await lab.openLab();
    await lab.place("conical-flask");
    await lab.addSolution("ch3cooh", "0.1", "20");
    await lab.closePanel();
    await lab.place("burette");
    await lab.addSolution("naoh", "0.1", "50");
    await lab.openPanel("properties");
    await lab.choose("titration-target", "Conical flask");
    const status = () => lab.page.$eval(byId("props-info"), (el) => el.innerText);
    await lab.press(byId("deliver-5"));
    await lab.press(byId("deliver-5"));
    check(/pH 4\.7/.test(await status()), `half-way pH = pKa 4.74: ${await status()}`);
    await lab.press(byId("deliver-5"));
    await lab.press(byId("deliver-5"));
    check(/pH 8\.7/.test(await status()), `equivalence pH 8.7: ${await status()}`);
    await lab.press(byId("deliver-5"));
    check(/pH 12\.0/.test(await status()), `excess base pH 12.0: ${await status()}`);
    await lab.closePanel();
    await lab.press(`${byId("bench-item-conical-flask")} button`);
    await lab.openPanel("analysis");
    await lab.reach(byId("titration-curve"));
    const c = await lab.contents();
    near(c.CH3COONa.mol, 0.002, 1e-6, "all acetic acid has become acetate");
  },

  "a tutorial set-up reacts when the learner mixes it": async (lab) => {
    await lab.page.goto(`${BASE}/experiments/exp-na2co3-hcl`, { waitUntil: "networkidle0" });
    const start = await lab.page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find((b) =>
        b.textContent.includes("Start in lab"),
      );
      button.dataset.testid = "start-in-lab";
      return !!button;
    });
    check(start, "the tutorial offers Start in lab");
    await lab.press(byId("start-in-lab"));
    await lab.page.waitForFunction(() => location.pathname === "/lab");
    await sleep(500);
    check((await lab.page.$(byId("vessel-bubbles"))) === null, "no gas before mixing");
    await lab.openPanel("properties");
    await lab.press(byId("stir-here-btn"));
    await lab.waitToSee("CO2 escaped as gas");
    const c = await lab.contents();
    check(!c.Na2CO3 && c.NaCl.mol > 0, `carbonate has become salt: ${Object.keys(c)}`);
    check((await lab.page.$(byId("vessel-bubbles"))) !== null, "gas after mixing");
  },
};

const only = process.argv[2];
const browser = await launchBrowser(DEVICES[0].viewport);
for (const device of DEVICES) {
  for (const [title, run] of Object.entries(SCENARIOS)) {
    if (only && !`${device.name}: ${title}`.includes(only)) continue;
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport(device.viewport);
    const problems = [];
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    page.on("pageerror", (e) => problems.push(String(e?.message ?? e)));
    const lab = new Learner(page, device.phone);
    const label = `${device.name}: ${title}`;
    try {
      await run(lab);
      check(problems.length === 0, `browser errors: ${problems.join(" | ")}`);
      console.log("OK  ", label);
    } catch (e) {
      failures++;
      console.log("FAIL", label, "-", e.message);
    }
    const file = label.replace(/[^\w]+/g, "-").toLowerCase().slice(0, 60);
    await page.screenshot({ path: `${SHOTS}/workflow-${file}.png` }).catch(() => {});
    await context.close();
  }
}
await browser.close();
console.log(failures === 0 ? "\nAll workflow scenarios passed." : `\n${failures} scenario(s) failed.`);
process.exitCode = failures === 0 ? 0 : 1;
