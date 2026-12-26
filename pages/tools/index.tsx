import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { ArrowRightIcon } from "@heroicons/react/solid";
import { SearchIcon, XIcon } from "@heroicons/react/outline";
import { Header, Footer, ToolCard } from "@/components";
import { useTranslation } from "@/hooks/useTranslation";
import {
  tools,
  TOOL_CATEGORIES,
  type ToolCategory,
} from "@/lib/tools-config";
import { SITE_URL, SITE_NAME, getFullUrl } from "@/lib/constants";

type CategoryFilter = "all" | ToolCategory;

export default function ToolsPage(): JSX.Element {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const pageUrl = getFullUrl("/tools", locale);
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Sync category & search query from URL on initial mount
  useEffect(() => {
    if (!router.isReady) return;
    const cat = router.query.category;
    const q = router.query.q;
    if (
      typeof cat === "string" &&
      ["all", "writing", "media", "links", "utilities"].includes(cat)
    ) {
      setSelectedCategory(cat as CategoryFilter);
    }
    if (typeof q === "string") {
      setSearchQuery(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  const updateUrlFilters = (nextCategory: CategoryFilter, nextQuery: string) => {
    const query: Record<string, string> = {};
    if (nextCategory !== "all") query.category = nextCategory;
    if (nextQuery.trim()) query.q = nextQuery.trim();
    router.replace({ pathname: router.pathname, query }, undefined, {
      shallow: true,
    });
  };

  const availableTools = useMemo(
    () => tools.filter((tool) => tool.available),
    [],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: availableTools.length,
      writing: 0,
      media: 0,
      links: 0,
      utilities: 0,
    };
    availableTools.forEach((tool) => {
      counts[tool.category] += 1;
    });
    return counts;
  }, [availableTools]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTools = useMemo(() => {
    return availableTools.filter((tool) => {
      if (selectedCategory !== "all" && tool.category !== selectedCategory) {
        return false;
      }
      if (!normalizedQuery) return true;
      const name = t(tool.nameKey).toLowerCase();
      const desc = t(tool.descriptionKey).toLowerCase();
      return (
        name.includes(normalizedQuery) ||
        desc.includes(normalizedQuery) ||
        tool.id.includes(normalizedQuery)
      );
    });
  }, [availableTools, selectedCategory, normalizedQuery, t]);

  const showGrouped = selectedCategory === "all" && !normalizedQuery;

  return (
    <div className="flex flex-col items-center m-0 min-h-screen">
      <Head>
        <title>{`${t("tools.pageTitle")} | ${SITE_NAME}`}</title>
        <meta name="description" content={t("tools.pageDescription")} />
        <meta
          name="keywords"
          content="word counter, character counter, reading time calculator, title case converter, case changer, qr code generator, cover image generator, background remover, pdf signer, json formatter, url shortener, free creator tools, writing tools, SEO tools"
        />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
        <link rel="canonical" href={pageUrl} />

        {/* Hreflang */}
        <link rel="alternate" hrefLang="en" href={`${SITE_URL}/tools`} />
        <link rel="alternate" hrefLang="x-default" href={`${SITE_URL}/tools`} />

        {/* Robots */}
        <meta
          name="robots"
          content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
        />

        {/* Open Graph */}
        <meta property="og:site_name" content={SITE_NAME} />
        <meta
          property="og:title"
          content={`${t("tools.pageTitle")} | ${SITE_NAME}`}
        />
        <meta property="og:description" content={t("tools.pageDescription")} />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={`${SITE_URL}/og-image.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta
          property="og:image:alt"
          content="Free Creator & Writing Tools - Cover Images, Background Remover, PDF Signer, URL Shortener, QR Code, JSON Formatter, Title Case & Word Counter"
        />
        <meta property="og:locale" content="en_US" />

        {/* Twitter Card */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content={`${t("tools.pageTitle")} | ${SITE_NAME}`}
        />
        <meta name="twitter:description" content={t("tools.pageDescription")} />
        <meta name="twitter:image" content={`${SITE_URL}/og-image.png`} />

        {/* Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "CollectionPage",
              name: t("tools.pageTitle"),
              description: t("tools.pageDescription"),
              url: pageUrl,
              isPartOf: {
                "@type": "WebSite",
                name: SITE_NAME,
                url: SITE_URL,
              },
              mainEntity: {
                "@type": "ItemList",
                itemListElement: availableTools.map((tool, index) => ({
                  "@type": "ListItem",
                  position: index + 1,
                  name: t(tool.nameKey),
                  url: tool.external ? tool.href : `${SITE_URL}${tool.href}`,
                })),
              },
            }),
          }}
        />

        {/* Breadcrumb Schema */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: t("header.home"),
                  item: getFullUrl("/", locale),
                },
                {
                  "@type": "ListItem",
                  position: 2,
                  name: t("tools.pageTitle"),
                  item: pageUrl,
                },
              ],
            }),
          }}
        />
      </Head>

      <Header />

      <main
        id="main-content"
        className="flex-1 w-full max-w-screen-lg px-4 py-6 sm:py-12"
      >
        {/* Breadcrumb */}
        <nav className="text-sm mb-4 sm:mb-6" aria-label="Breadcrumb">
          <ol className="flex items-center gap-2 text-gray-600 dark:text-gray-400">
            <li>
              <Link
                href="/"
                className="hover:text-violet-600 dark:hover:text-violet-400 transition"
              >
                {t("header.home")}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li className="text-gray-900 dark:text-zinc-100 font-medium">
              {t("header.tools")}
            </li>
          </ol>
        </nav>

        {/* Hero Section */}
        <section className="text-center mb-6 sm:mb-8">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-gray-900 dark:text-zinc-100 mb-2.5">
            {t("tools.heroTitle")}
          </h1>
          <p className="text-base text-gray-600 dark:text-gray-400 max-w-2xl mx-auto px-2">
            {t("tools.heroDescription")}
          </p>
        </section>

        {/* Category Filter & Search Controls */}
        <section
          aria-label="Filter tools"
          className="mb-8 flex flex-col gap-4"
        >
          <div className="relative max-w-md w-full mx-auto">
            <SearchIcon
              className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                updateUrlFilters(selectedCategory, val);
              }}
              placeholder="Search tools (e.g. cover image, PDF, word count)…"
              aria-label="Search free tools"
              className="w-full pl-11 pr-10 py-2.5 text-sm rounded-xl bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border text-gray-900 dark:text-zinc-100 placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  updateUrlFilters(selectedCategory, "");
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                <XIcon className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                updateUrlFilters("all", searchQuery);
              }}
              aria-pressed={selectedCategory === "all"}
              className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                selectedCategory === "all"
                  ? "bg-violet-600 text-white shadow-sm"
                  : "bg-zinc-100 dark:bg-darkOffset text-gray-700 dark:text-gray-300 border border-zinc-200 dark:border-dark-border hover:border-violet-400"
              }`}
            >
              All Tools ({categoryCounts.all})
            </button>
            {TOOL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  updateUrlFilters(cat.id, searchQuery);
                }}
                aria-pressed={selectedCategory === cat.id}
                className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                  selectedCategory === cat.id
                    ? "bg-violet-600 text-white shadow-sm"
                    : "bg-zinc-100 dark:bg-darkOffset text-gray-700 dark:text-gray-300 border border-zinc-200 dark:border-dark-border hover:border-violet-400"
                }`}
              >
                {cat.label} ({categoryCounts[cat.id]})
              </button>
            ))}
          </div>
        </section>

        {/* Tools Listing */}
        <section aria-live="polite">
          {showGrouped ? (
            <div className="space-y-10">
              {TOOL_CATEGORIES.map((category) => {
                const categoryTools = availableTools.filter(
                  (tool) => tool.category === category.id,
                );
                if (categoryTools.length === 0) return null;
                return (
                  <div key={category.id}>
                    <div className="mb-4">
                      <h2 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-zinc-100">
                        {category.label}
                      </h2>
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">
                        {category.description}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                      {categoryTools.map((tool) => (
                        <ToolCard
                          key={tool.id}
                          nameKey={tool.nameKey}
                          descriptionKey={tool.descriptionKey}
                          href={tool.href}
                          icon={tool.icon}
                          available={tool.available}
                          external={tool.external}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : filteredTools.length > 0 ? (
            <div>
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-zinc-100 mb-4">
                {selectedCategory === "all"
                  ? `Showing ${filteredTools.length} matching ${
                      filteredTools.length === 1 ? "tool" : "tools"
                    }`
                  : TOOL_CATEGORIES.find((c) => c.id === selectedCategory)
                      ?.label}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {filteredTools.map((tool) => (
                  <ToolCard
                    key={tool.id}
                    nameKey={tool.nameKey}
                    descriptionKey={tool.descriptionKey}
                    href={tool.href}
                    icon={tool.icon}
                    category={
                      selectedCategory === "all" ? tool.category : undefined
                    }
                    available={tool.available}
                    external={tool.external}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-12 px-4 rounded-xl bg-zinc-50 dark:bg-darkOffset border border-zinc-200 dark:border-dark-border">
              <p className="text-base font-medium text-gray-900 dark:text-zinc-100 mb-1">
                No tools matched &ldquo;{searchQuery}&rdquo;
              </p>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                Try a different keyword or browse all {availableTools.length} free tools.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("all");
                  updateUrlFilters("all", "");
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-violet-600 hover:bg-violet-700 rounded-lg transition-colors"
              >
                Reset filters
              </button>
            </div>
          )}
        </section>

        {/* Bottom CTA */}
        <section className="mt-10 sm:mt-14 p-5 sm:p-6 bg-violet-50 dark:bg-violet-900/20 rounded-xl border border-violet-100 dark:border-violet-800/60 text-center">
          <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-zinc-100 mb-2">
            {t("tools.bottomCtaTitle")}
          </h3>
          <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 mb-3 sm:mb-4">
            {t("tools.bottomCtaDescription")}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-violet-600 dark:text-violet-400 font-semibold hover:underline text-sm sm:text-base"
          >
            {t("tools.tryGenerator")}
            <ArrowRightIcon className="w-4 h-4" aria-hidden="true" />
          </Link>
        </section>
      </main>

      <Footer />
    </div>
  );
}
