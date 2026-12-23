import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useTheme } from "next-themes";
import {
  SunIcon,
  MoonIcon,
  StarIcon,
  ChevronDownIcon,
} from "@heroicons/react/solid";
import {
  MenuIcon,
  XIcon,
  PhotographIcon,
  DocumentTextIcon,
  LinkIcon,
  CodeIcon,
  QrcodeIcon,
  PencilIcon,
  ScissorsIcon,
  MenuAlt2Icon,
  ArrowRightIcon,
  GiftIcon,
  ExternalLinkIcon,
} from "@heroicons/react/outline";
import { useTranslation } from "@/hooks/useTranslation";
import { useDismiss } from "@/hooks/useDismiss";
import { useSavedWorkspace } from "@/hooks/useSavedWorkspace";
import { tools, TOOL_CATEGORY_LABELS } from "@/lib/tools-config";
import type { ToolIcon } from "@/types";
import { UserMenu, UserMenuMobile } from "@/components/UserMenu";

const toolIconMap: Record<ToolIcon, typeof DocumentTextIcon> = {
  photograph: PhotographIcon,
  document: DocumentTextIcon,
  link: LinkIcon,
  code: CodeIcon,
  qrcode: QrcodeIcon,
  pencil: PencilIcon,
  scissors: ScissorsIcon,
  text: MenuAlt2Icon,
  calculator: DocumentTextIcon,
  chart: DocumentTextIcon,
  clock: DocumentTextIcon,
  gift: GiftIcon,
};

export default function Header() {
  const { systemTheme, theme, setTheme } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { totalCount: savedCount } = useSavedWorkspace();
  const [mounted, setMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [toolsDropdownOpen, setToolsDropdownOpen] = useState(false);
  const [mobileToolsExpanded, setMobileToolsExpanded] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const toolsDropdownRef = useRef<HTMLDivElement>(null);
  const toolsButtonRef = useRef<HTMLButtonElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const wasMenuOpen = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Handle scroll for sticky header
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Dismiss tools dropdown / mobile menu on outside click + Escape
  useDismiss(toolsDropdownRef, toolsDropdownOpen, () =>
    setToolsDropdownOpen(false),
    { returnFocusRef: toolsButtonRef },
  );
  useDismiss(menuRef, mobileMenuOpen, () => setMobileMenuOpen(false), {
    returnFocusRef: hamburgerRef,
  });

  // Move focus into the drawer on open, back to the trigger on close
  useEffect(() => {
    if (mobileMenuOpen) {
      drawerPanelRef.current?.focus();
    } else if (wasMenuOpen.current) {
      hamburgerRef.current?.focus();
    }
    wasMenuOpen.current = mobileMenuOpen;
  }, [mobileMenuOpen]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setToolsDropdownOpen(false);
    setMobileToolsExpanded(false);
  }, [router.pathname]);

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [mobileMenuOpen]);

  const isActiveLink = (path: string) => {
    if (path === "/") {
      return router.pathname === "/";
    }
    return router.pathname.startsWith(path);
  };

  const navLinks = [
    { href: "/", label: t("header.home") },
    { href: "/dashboard/saved", label: "Saved", badge: savedCount },
    { href: "/faq", label: "FAQ" },
  ];

  const availableTools = tools.filter((tool) => tool.available);

  const renderThemeChanger = (isMobile = false) => {
    // Reserve the toggle's footprint before mount to avoid layout shift
    if (!mounted) {
      return isMobile ? (
        <div className="w-full px-4 py-3 h-12" aria-hidden="true" />
      ) : (
        <div className="w-9 h-9 rounded-lg" aria-hidden="true" />
      );
    }
    const currentTheme = theme === "system" ? systemTheme : theme;
    const baseClasses = isMobile
      ? "flex items-center gap-3 w-full px-4 py-3 text-left hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors"
      : "p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors";

    if (currentTheme === "dark") {
      return (
        <button
          className={baseClasses}
          onClick={() => setTheme("light")}
          aria-label="Switch to light mode"
        >
          <SunIcon className="w-5 h-5 text-yellow-500" aria-hidden="true" />
          {isMobile && (
            <span className="text-gray-700 dark:text-gray-300">Light Mode</span>
          )}
        </button>
      );
    }
    return (
      <button
        className={baseClasses}
        onClick={() => setTheme("dark")}
        aria-label="Switch to dark mode"
      >
        <MoonIcon
          className="w-5 h-5 text-gray-700 dark:text-gray-300"
          aria-hidden="true"
        />
        {isMobile && (
          <span className="text-gray-700 dark:text-gray-300">Dark Mode</span>
        )}
      </button>
    );
  };

  return (
    <>
      <header
        className={`sticky top-0 z-50 w-full transition-colors duration-300 ${
          isScrolled
            ? "bg-white/90 dark:bg-black/90 backdrop-blur-md shadow-sm"
            : "bg-white dark:bg-black"
        } border-b border-gray-200 dark:border-dark-border`}
      >
        <nav
          aria-label="Main navigation"
          className="max-w-6xl mx-auto px-4 sm:px-6"
        >
          <div className="flex justify-between items-center h-16">
            {/* Logo */}
            <Link
              href="/"
              className="flex items-center gap-2 hover:opacity-80 transition min-w-0"
              aria-label="Article Idea Generator - Home"
            >
              <svg
                className="w-7 h-7 sm:w-8 sm:h-8 text-violet-500 flex-shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
                />
              </svg>
              <span className="font-bold text-[15px] sm:text-lg text-gray-900 dark:text-white truncate">
                Article Idea Generator
              </span>
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActiveLink(link.href) ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-medium transition-colors ${
                    isActiveLink(link.href)
                      ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30"
                      : "text-gray-700 dark:text-gray-300 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-gray-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {link.label}
                  {mounted && typeof link.badge === "number" && link.badge > 0 && (
                    <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300 tabular-nums">
                      {link.badge}
                    </span>
                  )}
                </Link>
              ))}

              {/* Tools Dropdown */}
              <div className="relative" ref={toolsDropdownRef}>
                <button
                  ref={toolsButtonRef}
                  onClick={() => setToolsDropdownOpen(!toolsDropdownOpen)}
                  className={`flex items-center gap-1 px-4 py-2 rounded-lg font-medium transition-colors ${
                    isActiveLink("/tools")
                      ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30"
                      : "text-gray-700 dark:text-gray-300 hover:text-violet-600 dark:hover:text-violet-400 hover:bg-gray-100 dark:hover:bg-zinc-800"
                  }`}
                  aria-expanded={toolsDropdownOpen}
                  aria-haspopup="true"
                  aria-controls="tools-dropdown-menu"
                >
                  {t("header.tools")}
                  <ChevronDownIcon
                    className={`w-4 h-4 transition-transform duration-200 ${
                      toolsDropdownOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {/* Dropdown Mega-Menu */}
                {toolsDropdownOpen && (
                  <div
                    id="tools-dropdown-menu"
                    className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-[540px] max-w-[calc(100vw-2rem)] bg-white dark:bg-dark-card rounded-xl shadow-xl border border-gray-200 dark:border-dark-border p-3 z-50"
                  >
                    <div className="grid grid-cols-2 gap-1.5">
                      {availableTools.map((tool) => {
                        const Icon =
                          toolIconMap[tool.icon] || DocumentTextIcon;
                        const isCurrent =
                          !tool.external && router.pathname === tool.href;
                        const itemClass = `group flex items-start gap-3 p-2.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                          isCurrent
                            ? "bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300"
                            : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800"
                        }`;
                        const innerContent = (
                          <>
                            <div
                              className={`p-2 rounded-lg flex-shrink-0 ${
                                isCurrent
                                  ? "bg-violet-100 dark:bg-violet-900/50 text-violet-600 dark:text-violet-300"
                                  : "bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-400 group-hover:bg-violet-100 dark:group-hover:bg-violet-900/40"
                              }`}
                            >
                              <Icon className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 text-sm font-semibold text-gray-900 dark:text-zinc-100 group-hover:text-violet-600 dark:group-hover:text-violet-400">
                                <span className="truncate">{t(tool.nameKey)}</span>
                                {tool.external && (
                                  <ExternalLinkIcon
                                    className="w-3.5 h-3.5 text-gray-400 flex-shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                {TOOL_CATEGORY_LABELS[tool.category]}
                              </div>
                            </div>
                          </>
                        );

                        if (tool.external) {
                          return (
                            <a
                              key={tool.id}
                              href={tool.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setToolsDropdownOpen(false)}
                              className={itemClass}
                            >
                              {innerContent}
                            </a>
                          );
                        }

                        return (
                          <Link
                            key={tool.id}
                            href={tool.href}
                            aria-current={isCurrent ? "page" : undefined}
                            className={itemClass}
                          >
                            {innerContent}
                          </Link>
                        );
                      })}
                    </div>

                    <div className="mt-2 pt-2 border-t border-gray-200 dark:border-dark-border flex items-center justify-between px-2">
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        100% free · Browser-powered tools
                      </span>
                      <Link
                        href="/tools"
                        aria-current={
                          router.pathname === "/tools" ? "page" : undefined
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300"
                      >
                        Browse all {availableTools.length} tools
                        <ArrowRightIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Desktop Right Section */}
            <div className="hidden md:flex items-center gap-2">
              {renderThemeChanger()}

              <a
                href="https://github.com/Olanetsoft/article-idea-generator/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors"
                aria-label="Star on GitHub"
              >
                <StarIcon
                  className="w-5 h-5 text-yellow-500"
                  aria-hidden="true"
                />
                <span className="font-medium text-sm">Star on GitHub</span>
              </a>

              <UserMenu />
            </div>

            {/* Mobile Menu Button */}
            <div className="flex md:hidden items-center gap-1">
              {renderThemeChanger()}
              <button
                ref={hamburgerRef}
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="p-2.5 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors active:scale-95"
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-menu"
              >
                {mobileMenuOpen ? (
                  <XIcon className="w-6 h-6" aria-hidden="true" />
                ) : (
                  <MenuIcon className="w-6 h-6" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </nav>
      </header>

      {/* Mobile Menu — rendered outside <header> so backdrop-filter on scrolled header
          does not create a containing block that collapses fixed positioning to 0px */}
      <div
        id="mobile-menu"
        ref={menuRef as React.RefObject<HTMLDivElement>}
        aria-hidden={!mobileMenuOpen}
        className={`md:hidden fixed inset-x-0 top-16 bottom-0 z-40 transform transition-[transform,opacity,visibility] duration-300 ease-in-out ${
          mobileMenuOpen
            ? "translate-x-0 opacity-100 visible"
            : "translate-x-full opacity-0 invisible pointer-events-none"
        }`}
      >
        {/* Backdrop */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-black/30 dark:bg-black/50 transition-opacity ${
            mobileMenuOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setMobileMenuOpen(false)}
        />

        {/* Menu Panel */}
        <div
          ref={drawerPanelRef}
          tabIndex={-1}
          className={`absolute right-0 top-0 h-full w-full max-w-sm bg-white dark:bg-black shadow-xl transform transition-transform duration-300 ease-out flex flex-col focus:outline-none ${
            mobileMenuOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {/* Scrollable Drawer Content */}
          <div className="flex-1 overflow-y-auto overscroll-contain">
            {/* Navigation Links */}
            <div className="py-3 px-2">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActiveLink(link.href) ? "page" : undefined}
                  className={`flex items-center justify-between gap-3 px-4 py-3.5 mx-2 rounded-xl font-medium transition-colors ${
                    isActiveLink(link.href)
                      ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30"
                      : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800 active:scale-[0.98]"
                  }`}
                >
                  <span>{link.label}</span>
                  {mounted && typeof link.badge === "number" && link.badge > 0 && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300 tabular-nums">
                      {link.badge}
                    </span>
                  )}
                </Link>
              ))}

              {/* Tools Section - Collapsible */}
              <div className="mx-2 mt-1">
                <button
                  onClick={() => setMobileToolsExpanded(!mobileToolsExpanded)}
                  aria-expanded={mobileToolsExpanded}
                  aria-controls="mobile-tools-list"
                  className={`flex items-center justify-between w-full px-4 py-3.5 rounded-xl font-medium transition-colors ${
                    isActiveLink("/tools")
                      ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30"
                      : "text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800 active:scale-[0.98]"
                  }`}
                >
                  <span>{t("header.tools")}</span>
                  <ChevronDownIcon
                    className={`w-5 h-5 transition-transform duration-200 ${
                      mobileToolsExpanded ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {/* Tool Sub-links */}
                <div
                  id="mobile-tools-list"
                  aria-hidden={!mobileToolsExpanded}
                  className={`overflow-hidden transition-[max-height,opacity,visibility] duration-300 ease-in-out ${
                    mobileToolsExpanded
                      ? "max-h-[40rem] opacity-100 visible"
                      : "max-h-0 opacity-0 invisible"
                  }`}
                >
                  <div className="py-2 pl-4 space-y-1">
                    <Link
                      href="/tools"
                      aria-current={
                        router.pathname === "/tools" ? "page" : undefined
                      }
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm transition-colors ${
                        router.pathname === "/tools"
                          ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30"
                          : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-zinc-800"
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-current opacity-50"
                        aria-hidden="true"
                      />
                      All Tools
                    </Link>
                    {availableTools.map((tool) =>
                      tool.external ? (
                        <a
                          key={tool.id}
                          href={tool.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg text-sm transition-colors text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-zinc-800"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-current opacity-50 flex-shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{t(tool.nameKey)}</span>
                          </span>
                          <ExternalLinkIcon
                            className="w-3.5 h-3.5 text-gray-400 flex-shrink-0"
                            aria-hidden="true"
                          />
                        </a>
                      ) : (
                        <Link
                          key={tool.id}
                          href={tool.href}
                          aria-current={
                            router.pathname === tool.href ? "page" : undefined
                          }
                          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm transition-colors ${
                            router.pathname === tool.href
                              ? "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30"
                              : "text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-zinc-800"
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-current opacity-50"
                            aria-hidden="true"
                          />
                          {t(tool.nameKey)}
                        </Link>
                      ),
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Divider */}
            <div className="mx-4 border-t border-gray-200 dark:border-dark-border" />

            {/* Theme & GitHub Section */}
            <div className="py-3 px-2">
              {/* Theme Toggle */}
              <div className="mx-2">
                {mounted && (
                  <button
                    className="flex items-center gap-3 w-full px-4 py-3.5 rounded-xl text-left text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors active:scale-[0.98]"
                    onClick={() =>
                      setTheme(
                        (theme === "system" ? systemTheme : theme) === "dark"
                          ? "light"
                          : "dark",
                      )
                    }
                  >
                    {(theme === "system" ? systemTheme : theme) === "dark" ? (
                      <>
                        <SunIcon
                          className="w-5 h-5 text-yellow-500"
                          aria-hidden="true"
                        />
                        <span>Light Mode</span>
                      </>
                    ) : (
                      <>
                        <MoonIcon
                          className="w-5 h-5 text-gray-600"
                          aria-hidden="true"
                        />
                        <span>Dark Mode</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* GitHub Link */}
              <a
                href="https://github.com/Olanetsoft/article-idea-generator/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 mx-2 px-4 py-3.5 rounded-xl text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors active:scale-[0.98]"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  className="fill-current"
                  aria-hidden="true"
                >
                  <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                </svg>
                <span>Star on GitHub</span>
                <StarIcon
                  className="w-5 h-5 text-yellow-500 ml-auto"
                  aria-hidden="true"
                />
              </a>

              {/* User Account - Mobile */}
              <div className="mx-2 mt-2 pb-4">
                <UserMenuMobile onNavigate={() => setMobileMenuOpen(false)} />
              </div>
            </div>
          </div>

          {/* CTA Button - Non-overlapping sticky footer */}
          <div className="shrink-0 p-4 border-t border-gray-200 dark:border-dark-border bg-white dark:bg-black">
            <Link
              href="/"
              className="flex items-center justify-center gap-2 w-full px-4 py-3.5 bg-violet-500 hover:bg-violet-600 text-white font-semibold rounded-xl transition-[background-color,box-shadow] shadow-lg hover:shadow-xl active:scale-[0.98]"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
              Generate Ideas
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
