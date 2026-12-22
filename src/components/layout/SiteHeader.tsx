"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useI18n, type TranslationKey } from "@/i18n/I18nProvider";

interface NavItem {
  href: string;
  key: TranslationKey;
}

const PRIMARY_NAV: NavItem[] = [
  { href: "/", key: "nav.home" },
  { href: "/lab", key: "nav.lab" },
  { href: "/experiments", key: "nav.experiments" },
  { href: "/periodic-table", key: "nav.periodicTable" },
  { href: "/chemicals", key: "nav.chemicals" },
  { href: "/calculators", key: "nav.calculators" },
  { href: "/learn", key: "nav.learning" },
  { href: "/my-experiments", key: "nav.myExperiments" },
  { href: "/about", key: "nav.about" },
];

const DESKTOP_NAV: Array<NavItem & { shortKey: TranslationKey }> = [
  { href: "/", key: "nav.home", shortKey: "nav.home" },
  { href: "/lab", key: "nav.lab", shortKey: "nav.labShort" },
  { href: "/experiments", key: "nav.experiments", shortKey: "nav.experimentsShort" },
  { href: "/periodic-table", key: "nav.periodicTable", shortKey: "nav.periodicShort" },
  { href: "/chemicals", key: "nav.chemicals", shortKey: "nav.chemicalsShort" },
];

const MORE_NAV: NavItem[] = [
  { href: "/calculators", key: "nav.calculators" },
  { href: "/learn", key: "nav.learning" },
  { href: "/my-experiments", key: "nav.myExperiments" },
  { href: "/about", key: "nav.about" },
];

export function SiteHeader() {
  const { t, locale, setLocale } = useI18n();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);
  const moreIsActive = MORE_NAV.some((item) => isActive(item.href));

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg-elevated/90 backdrop-blur-xl shadow-[0_8px_28px_rgba(0,0,0,0.14)] no-print">
      <div className="max-w-[1400px] mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-16 gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-bold text-sm sm:text-base shrink-0"
            aria-label={t("app.name")}
          >
            <span
              aria-hidden
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-sky-300 text-accent-contrast font-black text-sm shadow-[0_5px_16px_rgba(54,216,220,0.2)]"
            >
              VL
            </span>
            <span className="hidden sm:inline text-text tracking-tight">{t("app.name")}</span>
            <span className="sm:hidden text-text">UVSL</span>
          </Link>

          <nav
            aria-label={t("nav.menu")}
            className="hidden lg:flex items-center gap-1 flex-1 justify-end"
          >
            {DESKTOP_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-label={t(item.key)}
                aria-current={isActive(item.href) ? "page" : undefined}
                onClick={() => setMoreOpen(false)}
                className={`site-nav-link rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors ${
                  isActive(item.href)
                    ? "bg-accent/12 text-accent"
                    : "text-text-muted hover:text-text hover:bg-white/[0.04]"
                }`}
              >
                {t(item.shortKey)}
              </Link>
            ))}
            <div
              className="relative"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setMoreOpen(false);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setMoreOpen(false);
              }}
            >
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-haspopup="true"
                aria-controls="desktop-more-links"
                aria-label={t("nav.explore")}
                onClick={() => setMoreOpen((open) => !open)}
                className={`site-nav-link inline-flex items-center gap-1 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors ${
                  moreIsActive || moreOpen
                    ? "bg-accent/12 text-accent"
                    : "text-text-muted hover:text-text hover:bg-white/[0.04]"
                }`}
              >
                {t("nav.explore")}
                <svg aria-hidden="true" viewBox="0 0 16 16" className={`h-3.5 w-3.5 transition-transform ${moreOpen ? "rotate-180" : ""}`} fill="none">
                  <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {moreOpen && (
                <div
                  id="desktop-more-links"
                  className="site-nav-popover"
                  aria-label={t("nav.exploreMore")}
                >
                  <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-text-faint">
                    {t("nav.exploreMore")}
                  </p>
                  {MORE_NAV.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive(item.href) ? "page" : undefined}
                      onClick={() => setMoreOpen(false)}
                      className={`site-nav-popover-link ${
                        isActive(item.href) ? "text-accent bg-accent/10" : "text-text-muted hover:text-text hover:bg-white/[0.05]"
                      }`}
                    >
                      {t(item.key)}
                      <span aria-hidden="true" className="text-text-faint">↗</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex rounded-xl border border-border-strong/70 bg-bg/40 p-0.5 overflow-hidden text-xs"
              role="group"
              aria-label={t("common.language")}
            >
              <button
                type="button"
                onClick={() => setLocale("en")}
                aria-pressed={locale === "en"}
                className={`rounded-lg px-2.5 py-1.5 transition-colors ${locale === "en" ? "bg-accent text-accent-contrast font-bold shadow-sm" : "text-text-muted hover:bg-white/[0.05]"}`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale("bn")}
                aria-pressed={locale === "bn"}
                className={`font-bengali rounded-lg px-2.5 py-1.5 transition-colors ${locale === "bn" ? "bg-accent text-accent-contrast font-bold shadow-sm" : "text-text-muted hover:bg-white/[0.05]"}`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              className="lg:hidden btn btn-secondary !min-h-9 !px-3 !py-1.5 max-[359px]:!px-1.5"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}
            </button>
          </div>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-menu"
          aria-label={t("nav.menu")}
          className="lg:hidden border-t border-border bg-bg-elevated/98 shadow-xl"
        >
          <ul className="max-w-[1400px] mx-auto px-3 py-3 grid gap-1 sm:grid-cols-2 lg:px-6">
            {PRIMARY_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`block px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    isActive(item.href)
                      ? "bg-accent/12 text-accent"
                      : "text-text-muted hover:bg-white/[0.04] hover:text-text"
                  }`}
                >
                  {t(item.key)}
                </Link>
              </li>
            ))}
            <li className="flex items-center gap-2 px-3 py-2 text-xs text-text-faint border-t border-border mt-1 sm:col-span-2">
              <span className="badge badge-muted">{t("nav.physics")}</span>
              <span>{t("nav.comingLater")}</span>
              <span className="badge badge-muted ml-2">{t("nav.biology")}</span>
              <span>{t("nav.comingLater")}</span>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
