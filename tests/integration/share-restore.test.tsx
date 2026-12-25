/**
 * Share-link restore (integration): a bench encoded into the URL hash comes
 * back   1. on mount — a fresh visitor opening the link, and
 *   2. on hashchange — a link pasted into an ALREADY-OPEN lab tab (a
 *      fragment-only navigation never remounts the page, so the listener
 *      added for this case is what applies the bench).
 * The hash the "Copy link" button writes for the CURRENT bench must NOT
 * reload the workspace (a reload would reset selection under the user).
 *
 * Real pages, real zustand store, real encode/decode — only next/navigation
 * is mocked (no router in jsdom).
 */
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import React from "react";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/lab",
}));

import { I18nProvider } from "@/i18n/I18nProvider";
import LabPage from "@/app/lab/page";
import { useWorkspace } from "@/state/workspace-store";
import { encodeWorkspace } from "@/engines/bench/share";
import type { LabItem, LabWorkspace } from "@/domain/types";

const wrap = (node: React.ReactNode) => <I18nProvider>{node}</I18nProvider>;

function beakerItem(): LabItem {
  return {
    instanceId: "share-beaker",
    equipmentId: "beaker",
    x: 20,
    y: 40,
    contents: [],
    temperatureC: 25,
    label: "Beaker A",
  };
}

function shareHash(): string {
  const ws: LabWorkspace = { version: 1, items: [beakerItem()] };
  return `#${encodeWorkspace(ws)}`;
}

beforeEach(() => {
  useWorkspace.setState({ items: [], past: [], future: [], selectedId: null });
  window.location.hash = "";
});

afterEach(cleanup);

describe("share-link bench restore", () => {
  it("restores the shared bench on mount (fresh visitor)", async () => {
    window.location.hash = shareHash();
    render(wrap(<LabPage />));
    await waitFor(() =>
      expect(document.querySelector('[data-testid="bench-item-beaker"]')).not.toBeNull(),
    );
    expect(screen.getAllByText("Beaker A").length).toBeGreaterThan(0);
  });

  it("restores when the link is pasted into the open tab (hashchange)", async () => {
    render(wrap(<LabPage />));
    expect(document.querySelector('[data-testid^="bench-item-"]')).toBeNull();

    window.location.hash = shareHash();
    window.dispatchEvent(new Event("hashchange"));

    await waitFor(() =>
      expect(document.querySelector('[data-testid="bench-item-beaker"]')).not.toBeNull(),
    );
    expect(screen.getAllByText("Beaker A").length).toBeGreaterThan(0);
  });

  it("the Copy link button's own hash does not reload the workspace", async () => {
    render(wrap(<LabPage />));
    fireEvent.click(screen.getByTestId("palette-beaker"));
    const before = useWorkspace.getState().items[0];
    expect(before).toBeTruthy();

    fireEvent.click(screen.getByTestId("share-lab"));
    expect(window.location.hash.startsWith("#w=")).toBe(true);
    // Even if the browser delivers the hashchange for our own write, the
    // workspace must not be reloaded (same item object, not a fresh one).
    window.dispatchEvent(new Event("hashchange"));

    expect(useWorkspace.getState().items[0]).toBe(before);
  });
});
