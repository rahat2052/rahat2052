import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "./globals.css";
import { I18nProvider } from "@/i18n/I18nProvider";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const metadata: Metadata = {
  title: {
    default: "Universal Virtual Science Lab",
    template: "%s · Universal Virtual Science Lab",
  },
  description:
    "Interactive hybrid virtual laboratory: run validated chemistry experiments with deterministic calculations, molecular visualization, and synchronized analysis views.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b1220",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col">
        <I18nProvider>
          <a href="#main" className="skip-link">
            Skip to main content
          </a>
          <Suspense
            fallback={
              <header className="sticky top-0 z-40 border-b border-border bg-bg-elevated/95 backdrop-blur h-14 no-print" />
            }
          >
            <SiteHeader />
          </Suspense>
          <main id="main" className="flex-1 w-full max-w-[1400px] mx-auto px-3 sm:px-4 lg:px-6 py-4">
            {children}
          </main>
          <SiteFooter />
        </I18nProvider>
      </body>
    </html>
  );
}
