import React from "react";
import Link from "next/link";
import { Header, Footer } from "@/components";
import { RelatedTools } from "@/components/tools/RelatedTools";
import { useTranslation } from "@/hooks/useTranslation";

export interface ToolPageLayoutProps {
  /** Tool ID from lib/tools-config.ts (used for contextual RelatedTools) */
  toolId: string;
  /** Short breadcrumb label for this tool */
  breadcrumbLabel: string;
  /** Main page H1 heading */
  title: string;
  /** Supporting subtitle under the H1 */
  subtitle: string;
  /** Optional pill badge rendered above the H1 */
  badge?: React.ReactNode;
  /** Optional action buttons or trust pills rendered below the subtitle */
  heroExtra?: React.ReactNode;
  /** Optional <Head> element rendered at the top of the page shell */
  head?: React.ReactNode;
  /** Shared max-width class aligning breadcrumb, content, and RelatedTools */
  maxWidthClassName?: string;
  /** Whether to render RelatedTools automatically below children (default true) */
  showRelatedTools?: boolean;
  /** Optional modals, portals, or hidden elements rendered after Footer */
  overlays?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared layout shell for all tool pages under /tools/*.
 * Unifies surface palette, breadcrumb hierarchy, hero spacing,
 * keyboard landmarks (#main-content), and contextual RelatedTools.
 */
export function ToolPageLayout({
  toolId,
  breadcrumbLabel,
  title,
  subtitle,
  badge,
  heroExtra,
  head,
  maxWidthClassName = "max-w-6xl",
  showRelatedTools = true,
  overlays,
  children,
}: ToolPageLayoutProps): JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-white via-zinc-50/40 to-white dark:from-dark-bg dark:via-dark-bg dark:to-darkOffset">
      {head}
      <Header />

      <main
        id="main-content"
        className="flex flex-col items-center w-full flex-1 px-4 sm:px-6 py-6 sm:py-10"
      >
        {/* Unified Breadcrumb */}
        <nav
          className={`w-full ${maxWidthClassName} mb-5 sm:mb-6 text-sm`}
          aria-label="Breadcrumb"
        >
          <ol className="flex items-center gap-2 text-gray-600 dark:text-gray-400">
            <li>
              <Link
                href="/"
                className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
              >
                {t("header.home")}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                href="/tools"
                className="hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
              >
                {t("header.tools")}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li
              aria-current="page"
              className="text-gray-900 dark:text-white font-medium truncate"
            >
              {breadcrumbLabel}
            </li>
          </ol>
        </nav>

        {/* Unified Tool Hero */}
        <header className="w-full max-w-3xl text-center mb-7 sm:mb-9">
          {badge && <div className="mb-3.5 flex justify-center">{badge}</div>}
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 dark:text-white tracking-tight mb-3">
            {title}
          </h1>
          <p className="text-base sm:text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
            {subtitle}
          </p>
          {heroExtra && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {heroExtra}
            </div>
          )}
        </header>

        {/* Main Tool Workspace */}
        <div className={`w-full ${maxWidthClassName}`}>{children}</div>

        {/* Contextual Next-Step Tools */}
        {showRelatedTools && (
          <RelatedTools
            currentToolId={toolId}
            containerClassName={maxWidthClassName}
          />
        )}
      </main>

      <Footer />
      {overlays}
    </div>
  );
}
