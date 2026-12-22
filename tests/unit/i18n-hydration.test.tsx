/**
 * The server always renders English; a saved Bangla preference is read in the
 * browser. React hydrates a Suspense boundary (the site header is one) after
 * the page around it, so the language can change first. The boundary must
 * still hydrate against the English HTML and only then switch.
 */
import { Suspense, useEffect } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { I18nProvider, useI18n, useL } from "@/i18n/I18nProvider";

/** Switches the language as soon as the page around the boundary is ready. */
function SwitchEarly() {
  const { setLocale } = useI18n();
  useEffect(() => setLocale("bn"), [setLocale]);
  return null;
}

function Header() {
  const { t } = useI18n();
  const L = useL();
  return (
    <header>
      <a href="/lab">{t("nav.lab")}</a>
      <p>{L("Hello", "হ্যালো")}</p>
    </header>
  );
}

describe("saved language and hydration", () => {
  it("a language that arrives before a boundary has hydrated keeps the server HTML and then applies", async () => {
    const page = (
      <I18nProvider>
        <SwitchEarly />
        <Suspense fallback={null}>
          <Header />
        </Suspense>
      </I18nProvider>
    );
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = renderToString(page);
    const serverHeader = container.querySelector("header")!;
    expect(serverHeader).toHaveTextContent("Virtual LabHello");

    const recovered: unknown[] = [];
    await act(async () => {
      hydrateRoot(container, page, { onRecoverableError: (error) => recovered.push(error) });
    });

    expect(recovered).toEqual([]);
    expect(container.querySelector("header")).toBe(serverHeader);
    expect(serverHeader).toHaveTextContent("ভার্চুয়াল ল্যাবহ্যালো");
    expect(document.documentElement.lang).toBe("bn");
  });
});
