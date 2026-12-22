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

export function SiteHeader() {
  const { t, locale, setLocale } = useI18n();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg-elevated/95 backdrop-blur no-print">
      <div className="max-w-[1400px] mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-14 gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 font-bold text-sm sm:text-base shrink-0"
            aria-label={t("app.name")}
          >
            <span
              aria-hidden
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-contrast font-black text-sm"
            >
              VL
            </span>
            <span className="hidden sm:inline text-text">{t("app.name")}</span>
            <span className="sm:hidden text-text">UVSL</span>
          </Link>

          <nav
            aria-label={t("nav.menu")}
            className="hidden lg:flex items-center gap-0.5 flex-1 justify-center"
          >
            {PRIMARY_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`px-2.5 py-1.5 rounded-md text-[13px] font-medium transition-colors ${
                  isActive(item.href)
                    ? "bg-accent/15 text-accent"
                    : "text-text-muted hover:text-text hover:bg-bg-panel"
                }`}
              >
                {t(item.key)}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex rounded-full border border-border overflow-hidden text-xs shadow-sm"
              role="group"
              aria-label={t("common.language")}
            >
              <button
                type="button"
                onClick={() => setLocale("en")}
                aria-pressed={locale === "en"}
                className={`px-3 py-1.5 transition-colors ${locale === "en" ? "bg-accent text-accent-contrast font-bold" : "text-text-muted hover:bg-bg-panel"}`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale("bn")}
                aria-pressed={locale === "bn"}
                className={`px-3 py-1.5 transition-colors ${locale === "bn" ? "bg-accent text-accent-contrast font-bold" : "text-text-muted hover:bg-bg-panel"}`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              className="lg:hidden btn btn-secondary !min-h-9 !px-3 !py-1.5 gap-1.5"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span aria-hidden className="text-base leading-none">{menuOpen ? "✕" : "☰"}</span>
              <span className="text-xs">{menuOpen ? t("nav.closeMenu") : t("nav.openMenu")}</span>
            </button>
          </div>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-menu"
          aria-label={t("nav.menu")}
          className="lg:hidden border-t border-border bg-bg-elevated"
        >
          <ul className="max-w-[1400px] mx-auto px-3 py-2 grid gap-1">
            {PRIMARY_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={`block px-3 py-2.5 rounded-md text-sm font-medium ${
                    isActive(item.href)
                      ? "bg-accent/15 text-accent"
                      : "text-text-muted hover:bg-bg-panel"
                  }`}
                >
                  {t(item.key)}
                </Link>
              </li>
            ))}
            <li className="flex items-center gap-2 px-3 py-2 text-xs text-text-faint border-t border-border mt-1">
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
