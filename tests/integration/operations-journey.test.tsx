/**
 * Laboratory operations through the real page: buttons and fields in, bench
 * state and on-screen text out. The headline case is two containers prepared
 * independently and then combined.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/lab",
}));

import { I18nProvider } from "@/i18n/I18nProvider";
import LabPage from "@/app/lab/page";
import { liquidVolumeMl, massG, useWorkspace } from "@/state/workspace-store";

const st = () => useWorkspace.getState();
const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const type = (testId: string, value: string) =>
  fireEvent.change(screen.getByTestId(testId), { target: { value } });

function place(equipmentId: string) {
  click(`palette-${equipmentId}`);
  return st().items.at(-1)!.instanceId;
}

/** Click the item on the bench, as a user would. */
function choose(id: string) {
  const { equipmentId } = st().items.find((i) => i.instanceId === id)!;
  const nth = st().items.filter((i) => i.equipmentId === equipmentId).findIndex((i) => i.instanceId === id);
  fireEvent.click(screen.getAllByTestId(`bench-item-${equipmentId}`)[nth].querySelector("svg")!);
  expect(st().selectedId).toBe(id);
}

function addSolution(compoundId: string, molarity: string, ml: string) {
  type("add-chem-select", compoundId);
  type("add-mode", "solution");
  type("conc-value", molarity);
  type("volume-value", ml);
  click("add-substance");
}

function addLiquid(compoundId: string, ml: string) {
  type("add-chem-select", compoundId);
  type("volume-value", ml);
  click("add-substance");
}

const item = (id: string) => st().items.find((i) => i.instanceId === id)!;
const info = () => screen.getByTestId("props-info").textContent;
const error = () => screen.getByTestId("props-error").textContent;

beforeEach(async () => {
  cleanup();
  st().clearWorkspace();
  useWorkspace.setState({ past: [], future: [], log: [], titration: {} });
  render(
    <I18nProvider>
      <LabPage />
    </I18nProvider>,
  );
  await act(async () => undefined); // let the provider load the saved locale
});

describe("two containers, prepared independently, then combined", () => {
  it("volume, mass, temperature and amounts on screen all add up", () => {
    // Container A: 50 mL of 1 M salt solution at room temperature.
    const a = place("beaker");
    addSolution("nacl", "1", "50");
    expect(info()).toBe("Added Sodium chloride (50 mL of 1 M solution) to Beaker (250 mL).");

    // Container B: 100 mL of water, warmed to 70 °C.
    const b = place("beaker");
    addLiquid("h2o", "100");
    type("temp-input", "70");
    click("temp-apply");
    expect(screen.getByTestId("props-temp")).toHaveTextContent("70 °C");

    // Preparing B left A alone.
    expect(massG(item(a))).toBe(52.922);
    expect(item(a).temperatureC).toBe(25);

    // Combine A into B. With two containers the target is already chosen.
    choose(a);
    expect(screen.getByTestId("transfer-target")).toHaveValue(b);
    click("combine-btn");

    // The receiving container is now shown, with the result.
    expect(st().selectedId).toBe(b);
    expect(screen.getByTestId("props-title")).toHaveTextContent("Beaker (250 mL) #2");
    expect(info()).toBe("Combined Beaker (250 mL) into Beaker (250 mL) #2, now 150 mL, 55 °C.");
    const state = screen.getByTestId("props-state");
    expect(state).toHaveTextContent("150 / 250 mL");
    expect(state).toHaveTextContent("152.922 g");
    expect(screen.getByTestId("props-temp")).toHaveTextContent("55 °C");
    expect(screen.getByTestId("props-contents")).toHaveTextContent("0.3333 M in this liquid");
    expect(screen.getByTestId("mix-state")).toHaveTextContent("Not stirred yet");

    click("stir-here-btn");
    expect(screen.getByTestId("mix-state")).toHaveTextContent("evenly mixed");

    // A is empty and clean.
    choose(a);
    expect(screen.getByTestId("props-state")).toHaveTextContent("0 / 250 mL");
    expect(screen.getByTestId("props-temp")).toHaveTextContent("25 °C");
  });

  it("acid and base: they react, and the contents are what the engine says is left", async () => {
    const a = place("beaker");
    addSolution("hcl", "0.1", "50");
    const b = place("conical-flask");
    addSolution("naoh", "0.1", "50");
    choose(a);
    click("combine-btn");

    const contents = screen.getByTestId("props-contents");
    expect(contents).toHaveTextContent("NaCl");
    expect(contents).not.toHaveTextContent("HCl");
    expect(contents).not.toHaveTextContent("NaOH");
    expect(item(b).contents.map((c) => c.compoundId)).toEqual(["nacl", "h2o"]);
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 7.00");
    expect(info()).toContain("They reacted: HCl + NaOH → NaCl + H2O.");
  });
});

describe("pouring", () => {
  it("pours a chosen volume, repeats it, and refuses the pour that no longer works", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    const b = place("measuring-cylinder");
    choose(a);
    type("transfer-volume", "20");
    click("transfer-btn");
    // The receiving container is shown, with the result and the button to repeat it.
    expect(st().selectedId).toBe(b);
    expect(info()).toBe("Poured 20 mL from Beaker (250 mL) into Measuring cylinder (100 mL).");

    click("props-repeat");
    expect(liquidVolumeMl(item(b))).toBe(40);
    click("props-repeat");
    expect(error()).toBe("Only 10 mL is available to pour.");
    expect(liquidVolumeMl(item(b))).toBe(40);

    choose(a);
    expect(screen.queryByTestId("props-error")).toBeNull(); // the message belonged to the cylinder
    choose(b);
    click("measure-btn");
    expect(info()).toBe("Measuring cylinder (100 mL) holds 40 ± 0.5 mL.");
  });

  it("pours into a container tapped on the bench, with the volume asked for", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    const b = place("test-tube");
    const c = place("conical-flask");
    choose(b);
    expect(screen.getByTestId("begin-bench-pour")).toBeDisabled(); // nothing to pour
    choose(a);
    type("transfer-volume", "20");
    click("begin-bench-pour");
    fireEvent.click(screen.getByTestId("bench-item-conical-flask").querySelector("svg")!);
    expect(st().selectedId).toBe(c);
    expect(info()).toBe("Poured 20 mL from Beaker (250 mL) into Conical flask (250 mL).");
    expect(liquidVolumeMl(item(b))).toBe(0);

    // The next tap only selects.
    choose(b);
    expect(liquidVolumeMl(item(c))).toBe(20);
  });

  it("a refused pour on the bench leads back to the source and says why", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    const tube = place("test-tube"); // 30 mL
    const thermometer = place("thermometer");
    choose(a);
    type("transfer-volume", "40");
    click("begin-bench-pour");
    choose(thermometer); // not a container: selected, and the pour still waits
    expect(screen.getByTestId("cancel-bench-pour")).toBeInTheDocument();
    // Keyboard users choose the container with its button.
    fireEvent.click(screen.getByRole("button", { name: "Test tube (30 mL), 0 mL, 25 °C" }));
    expect(st().selectedId).toBe(a);
    expect(error()).toBe("Only 30 mL more fits in the receiving container.");
    expect(liquidVolumeMl(item(tube))).toBe(0);
    expect(screen.queryByTestId("cancel-bench-pour")).toBeNull();

    click("begin-bench-pour");
    click("cancel-bench-pour");
    choose(tube);
    expect(liquidVolumeMl(item(tube))).toBe(0);
  });

  it("an undone pour is no longer reported as done", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    const b = place("beaker");
    choose(a);
    type("transfer-volume", "20");
    click("transfer-btn");
    expect(st().selectedId).toBe(b);
    expect(info()).toContain("Poured 20 mL");
    click("undo-btn");
    expect(liquidVolumeMl(item(b))).toBe(0);
    expect(screen.queryByTestId("props-info")).toBeNull();
    click("redo-btn");
    expect(info()).toContain("Poured 20 mL");
    // Repeating something else from the notebook moves on as well.
    click("log-toggle");
    fireEvent.click(screen.getByRole("button", { name: "Repeat operation 1" }));
    expect(liquidVolumeMl(item(a))).toBe(80);
    expect(screen.queryByTestId("props-info")).toBeNull();
  });

  it("refuses zero, negative and unreadable volumes", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    const b = place("beaker");
    choose(a);
    for (const bad of ["0", "-5"]) {
      type("transfer-volume", bad);
      click("transfer-btn");
      expect(error()).toBe("Volume must be greater than zero.");
    }
    // "1e" in a number field: the browser reports an empty value and badInput.
    const field = screen.getByTestId("transfer-volume") as HTMLInputElement;
    type("transfer-volume", "");
    Object.defineProperty(field, "validity", { value: { badInput: true }, configurable: true });
    click("transfer-btn");
    expect(error()).toBe("Enter the volume as a number of mL.");
    expect(liquidVolumeMl(item(b))).toBe(0);
  });

  it("each portion poured is a new line in the analysis history, newest first", () => {
    const a = place("beaker");
    addSolution("agno3", "0.1", "50");
    const b = place("conical-flask");
    addSolution("nacl", "0.1", "50");
    choose(a);
    type("transfer-volume", "10");
    click("transfer-btn");
    click("props-repeat");

    click("tab-history");
    const precipitates = within(screen.getByTestId("experiment-history"))
      .getAllByRole("button")
      .map((entry) => entry.textContent!)
      .filter((text) => text.includes("precipitate"));
    expect(precipitates).toEqual([
      expect.stringMatching(/^Conical flask .*precipitate 0\.287 g/),
      expect.stringMatching(/^Conical flask .*precipitate 0\.143 g/),
    ]);

    // A line in the history leads back to its container.
    fireEvent.click(within(screen.getByTestId("experiment-history")).getAllByRole("button")[0]);
    expect(st().selectedId).toBe(b);
  });

  it("asks for a target when there is more than one", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    place("beaker");
    place("test-tube");
    choose(a);
    expect(screen.getByTestId("transfer-target")).toHaveValue("");
    click("transfer-btn");
    expect(error()).toBe("Choose a source and a receiving container.");
  });
});

describe("the add form only offers what exists", () => {
  it("a solution above the recorded solubility is added with a warning, before and after", () => {
    const a = place("beaker");
    type("add-chem-select", "kno3");
    type("add-mode", "solution");
    expect(screen.getByTestId("add-limit")).toHaveTextContent("Dissolves up to 3.12 M at room temperature.");
    type("conc-value", "4000");
    type("conc-unit", "mM");
    const warning = "Above the recorded solubility, about 3.12 M at room temperature.";
    expect(screen.getByTestId("chem-warning")).toHaveTextContent(warning);
    expect(screen.queryByTestId("add-limit")).toBeNull();
    click("add-substance");
    expect(info()).toContain(`Added Potassium nitrate (10 mL of 4 M solution) to Beaker (250 mL). ${warning}`);
    expect(item(a).contents).toHaveLength(1);
  });

  it("two stocks are listed apart with their own strength, and as one after stirring", () => {
    place("beaker");
    addSolution("hcl", "0.1", "10");
    expect(screen.getByTestId("props-contents")).not.toHaveTextContent("added as");
    addSolution("hcl", "1", "10");
    const rows = () => within(screen.getByTestId("props-contents")).getAllByRole("listitem").map((li) => li.textContent);
    expect(rows()).toEqual([
      expect.stringContaining("0.55 M in this liquid · added as 0.1 M"),
      expect.stringContaining("0.55 M in this liquid · added as 1 M"),
    ]);
    expect(screen.getByTestId("props-totals")).toHaveTextContent("HCl 0.011 mol (0.4011 g)");
    click("stir-here-btn");
    expect(rows()).toEqual([expect.stringMatching(/0\.011 mol · 20 mL0\.55 M in this liquid$/)]);
  });

  it("a solid weighed in kilograms reaches the analysis", async () => {
    place("beaker");
    addSolution("hcl", "1", "50");
    type("add-chem-select", "zn");
    type("solid-value", "0.001");
    type("solid-unit", "kg");
    click("add-substance");
    expect(await screen.findByTestId("analysis-ph")).toHaveTextContent("pH = 0.41"); // as for 1 g
  });

  it("the same chemical can be picked from the palette again after choosing another", () => {
    place("beaker");
    fireEvent.click(screen.getByRole("tab", { name: "Chemicals" }));
    click("chem-hcl");
    type("add-chem-select", "naoh");
    click("chem-hcl");
    expect(screen.getByTestId("add-chem-select")).toHaveValue("hcl");
  });

  it("asks for a chemical before adding", () => {
    place("beaker");
    click("add-substance");
    expect(error()).toBe("Choose a chemical first.");
  });

  it("limits the forms and shows the strongest solution", () => {
    place("beaker");
    const modes = () => within(screen.getByTestId("add-mode")).getAllByRole("option").map((o) => o.getAttribute("value"));
    type("add-chem-select", "zn");
    expect(modes()).toEqual(["solid"]);
    type("add-chem-select", "h2o");
    expect(modes()).toEqual(["liquid"]);
    type("add-chem-select", "hcl");
    expect(modes()).toEqual(["solution"]);
    expect(screen.getByTestId("add-limit")).toHaveTextContent("Up to 12.1 M at room temperature.");
    type("conc-value", "50");
    click("add-substance");
    expect(error()).toBe("The strongest Hydrochloric acid available is 12.1 M.");
    expect(st().items[0].contents).toEqual([]);
  });

  it("adding the same solid again adds up instead of vanishing", () => {
    const a = place("beaker");
    type("add-chem-select", "zn");
    type("solid-value", "1");
    click("add-substance");
    click("add-substance");
    expect(massG(item(a))).toBe(2);
    expect(screen.getByTestId("props-contents")).toHaveTextContent("2 g");
  });
});

describe("temperature", () => {
  it("heats, cools, sets and stops at the limit", () => {
    const a = place("beaker");
    click("heat-btn");
    expect(error()).toContain("This container is empty");
    addLiquid("h2o", "50");
    click("heat-btn");
    expect(info()).toBe("Heated Beaker (250 mL) to 35 °C.");
    click("cool-btn");
    click("cool-btn");
    expect(info()).toBe("Cooled Beaker (250 mL) to 15 °C.");

    // Typing alone does nothing: the bench changes when the value is applied.
    type("temp-input", "9");
    expect(item(a).temperatureC).toBe(15);
    type("temp-input", "90");
    fireEvent.submit(screen.getByTestId("temp-input").closest("form")!);
    expect(item(a).temperatureC).toBe(90);
    click("heat-btn");
    expect(item(a).temperatureC).toBe(100);
    click("heat-btn");
    expect(error()).toContain("Already at 100 °C");
    type("temp-input", "150");
    click("temp-apply");
    expect(error()).toBe("Choose a temperature from 0 to 100 °C for these contents.");
    expect(screen.getByTestId("temp-range")).toHaveTextContent("Supported here: 0 to 100 °C. Pressure is fixed at 1 atm.");
  });

  it("measuring glassware has no heating controls", () => {
    place("measuring-cylinder");
    expect(screen.queryByTestId("heat-btn")).toBeNull();
    expect(screen.getByTestId("temp-unsupported")).toHaveTextContent("Pour the liquid into a beaker or flask first");
  });

  it("a burner left on stops by itself at the limit", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    type("temp-input", "98");
    click("temp-apply");
    place("burner");
    type("tool-target", a);
    vi.useFakeTimers();
    try {
      click("heat-on-btn");
      act(() => void vi.advanceTimersByTime(4000));
      expect(item(a).temperatureC).toBe(100);
      expect(screen.getByTestId("heat-on-btn")).toBeInTheDocument(); // switched off again
      expect(error()).toContain("Already at 100 °C");
    } finally {
      vi.useRealTimers();
    }
  });

  it("selecting something else switches the burner off for good", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    const burner = place("burner");
    type("tool-target", a);
    vi.useFakeTimers();
    try {
      click("heat-on-btn");
      act(() => void vi.advanceTimersByTime(850));
      expect(item(a).temperatureC).toBe(27);
      choose(a);
      choose(burner);
      act(() => void vi.advanceTimersByTime(4000));
      expect(item(a).temperatureC).toBe(27);
      expect(screen.getByTestId("heat-on-btn")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("stirring and emptying", () => {
  it("dissolves a weighed solid and says how much", () => {
    const a = place("beaker");
    addLiquid("h2o", "50");
    type("add-chem-select", "nacl");
    type("solid-value", "20");
    click("add-substance");
    expect(screen.getByTestId("props-contents")).toHaveTextContent("undissolved solid");
    const stirrer = place("stirrer");
    type("tool-target", a);
    click("stir-btn");
    expect(info()).toBe(
      "Stirred Beaker (250 mL). The liquid is now homogeneous. 18 g of Sodium chloride dissolved. 2 g of Sodium chloride stayed solid: the solution is saturated.",
    );
    expect(st().selectedId).toBe(stirrer);
    expect(massG(item(a))).toBe(70);
  });

  it("empties a container, and undo brings the contents back", () => {
    const a = place("beaker");
    addSolution("hcl", "0.1", "50");
    click("clear-contents");
    expect(info()).toBe("Emptied Beaker (250 mL) (50 mL, 50.182 g discarded).");
    expect(item(a).contents).toEqual([]);
    click("clear-contents");
    expect(error()).toBe("This container is already empty.");
    click("undo-btn");
    expect(liquidVolumeMl(item(a))).toBe(50);
    expect(screen.getByTestId("props-title")).toHaveTextContent("Beaker (250 mL)"); // still selected
  });
});

describe("lab notebook", () => {
  it("lists every operation, repeats any of them, and explains the model", () => {
    const a = place("beaker");
    addLiquid("h2o", "20");
    click("heat-btn");
    expect(screen.getByTestId("log-latest")).toHaveTextContent("Heated Beaker (250 mL) to 35 °C.");
    click("log-toggle");
    const lines = within(screen.getByTestId("log-list")).getAllByRole("listitem");
    expect(lines.map((l) => l.textContent)).toEqual([
      "2.Heated Beaker (250 mL) to 35 °C.⟳",
      "1.Added Water (20 mL) to Beaker (250 mL).⟳",
    ]);
    expect(screen.getByTestId("model-assumptions")).toHaveTextContent("Volumes add up exactly");

    fireEvent.click(screen.getByRole("button", { name: "Repeat operation 1" }));
    expect(liquidVolumeMl(item(a))).toBe(40);
    expect(item(a).temperatureC).toBeCloseTo(30, 9); // 20 mL at 35 °C + 20 mL at 25 °C

    // A repeat that cannot work is refused next to the button.
    act(() => st().removeItem(a));
    click("repeat-btn");
    expect(screen.getByTestId("log-error")).toHaveTextContent("Could not repeat: That container is no longer on the bench.");
  });
});
