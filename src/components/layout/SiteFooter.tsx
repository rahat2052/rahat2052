"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-border bg-bg-elevated mt-8 no-print">
      <div className="max-w-[1400px] mx-auto px-3 sm:px-4 lg:px-6 py-6 text-sm text-text-muted">
        <div className="flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
          <p className="max-w-xl">
            <span className="badge badge-caution mr-2">Virtual</span>
            {t("app.virtualBanner")}
          </p>
          <nav aria-label="Footer" className="flex gap-4 flex-wrap">
            <Link href="/lab" className="hover:text-text">
              {t("nav.lab")}
            </Link>
            <Link href="/experiments" className="hover:text-text">
              {t("nav.experiments")}
            </Link>
            <Link href="/about" className="hover:text-text">
              {t("nav.about")}
            </Link>
          </nav>
        </div>
        <p className="mt-4 text-xs text-text-faint">
          {t("app.name")} — educational simulation. Chemistry engine v1 · Physics &amp; Biology{" "}
          {t("nav.comingLater")}.
        </p>
      </div>
    </footer>
  );
}
