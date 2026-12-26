import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { toast } from "react-hot-toast";
import {
  BookmarkIcon,
  ClipboardCopyIcon,
  DocumentTextIcon,
  DownloadIcon,
  MenuAlt2Icon,
  PhotographIcon,
  SearchIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from "@heroicons/react/outline";
import { DashboardLayout } from "@/components";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useAuth } from "@/contexts";
import { useSavedWorkspace } from "@/hooks/useSavedWorkspace";
import { getGradientCSS, DEFAULT_SETTINGS } from "@/lib/cover-image";

type WorkspaceTab = "all" | "titles" | "abstracts" | "covers";

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export default function SavedWorkspacePage(): JSX.Element {
  const router = useRouter();
  const { user, signInWithGoogle } = useAuth();
  const {
    titles,
    abstracts,
    coverPresets,
    totalCount,
    workspace,
    removeTitle,
    removeAbstract,
    removeCoverPreset,
    importWorkspaceJson,
    clearWorkspace,
  } = useSavedWorkspace();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  // Sync active tab from URL so views survive refresh
  useEffect(() => {
    if (!router.isReady) return;
    const tab = router.query.tab;
    if (
      typeof tab === "string" &&
      ["all", "titles", "abstracts", "covers"].includes(tab)
    ) {
      setActiveTab(tab as WorkspaceTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  const handleTabChange = (nextTab: WorkspaceTab) => {
    setActiveTab(nextTab);
    const query: Record<string, string> = {};
    if (nextTab !== "all") query.tab = nextTab;
    router.replace({ pathname: router.pathname, query }, undefined, {
      shallow: true,
    });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTitles = useMemo(() => {
    if (!normalizedQuery) return titles;
    return titles.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        (item.topic && item.topic.toLowerCase().includes(normalizedQuery)),
    );
  }, [titles, normalizedQuery]);

  const filteredAbstracts = useMemo(() => {
    if (!normalizedQuery) return abstracts;
    return abstracts.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.abstract.toLowerCase().includes(normalizedQuery),
    );
  }, [abstracts, normalizedQuery]);

  const filteredCovers = useMemo(() => {
    if (!normalizedQuery) return coverPresets;
    return coverPresets.filter(
      (item) =>
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.title.toLowerCase().includes(normalizedQuery),
    );
  }, [coverPresets, normalizedQuery]);

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied!`);
    } catch {
      toast.error("Failed to copy to clipboard");
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `article-idea-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast.success("Workspace exported as JSON");
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Backup file must be under 2MB");
      return;
    }
    try {
      const text = await file.text();
      const added = importWorkspaceJson(text);
      toast.success(
        added > 0
          ? `Imported ${added} new ${added === 1 ? "item" : "items"}`
          : "All items in this backup are already saved",
      );
    } catch {
      toast.error("Invalid workspace JSON file");
    }
  };

  const tabs: Array<{ id: WorkspaceTab; label: string; count: number }> = [
    { id: "all", label: "All Saved", count: totalCount },
    { id: "titles", label: "Titles", count: titles.length },
    { id: "abstracts", label: "Abstracts", count: abstracts.length },
    { id: "covers", label: "Cover Presets", count: coverPresets.length },
  ];

  const showTitles = activeTab === "all" || activeTab === "titles";
  const showAbstracts = activeTab === "all" || activeTab === "abstracts";
  const showCovers = activeTab === "all" || activeTab === "covers";

  const hasVisibleResults =
    (showTitles && filteredTitles.length > 0) ||
    (showAbstracts && filteredAbstracts.length > 0) ||
    (showCovers && filteredCovers.length > 0);

  return (
    <DashboardLayout
      title="Saved Workspace"
      description="Your bookmarked article titles, abstracts, and reusable cover image presets"
      allowGuest
    >
      {/* Calm guest notice banner */}
      {!user && (
        <div className="mb-6 p-4 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            Items are stored locally in this browser. Export a JSON backup anytime or sign in to access your link dashboard.
          </p>
          <button
            type="button"
            onClick={() => signInWithGoogle()}
            className="px-4 py-2 text-xs sm:text-sm font-medium rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-800 dark:text-gray-200 hover:border-violet-500 transition-colors whitespace-nowrap"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {/* Top Controls: Search + Export/Import/Clear */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
        <div className="relative flex-1 max-w-md">
          <SearchIcon
            className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved titles, abstracts, or presets…"
            aria-label="Search saved workspace"
            className="w-full pl-10 pr-9 py-2.5 text-sm rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear workspace search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-700 dark:hover:text-gray-200"
            >
              <XIcon className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-[38px] text-xs sm:text-sm font-medium rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-700 dark:text-gray-200 hover:border-violet-400 transition-colors"
          >
            <UploadIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            Import
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={totalCount === 0}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-[38px] text-xs sm:text-sm font-medium rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-gray-700 dark:text-gray-200 hover:border-violet-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <DownloadIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            Export JSON
          </button>
          {totalCount > 0 && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 sm:py-2 min-h-[42px] sm:min-h-[38px] text-xs sm:text-sm font-medium rounded-lg bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            >
              <TrashIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* WAI-ARIA Filter Tabs — balanced 2x2 grid on mobile, inline pills on desktop */}
      <div
        role="tablist"
        aria-label="Filter saved workspace items"
        className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 mb-6"
      >
        {tabs.map((tab, idx) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`saved-tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={isSelected}
              aria-controls="saved-tabpanel"
              tabIndex={isSelected ? 0 : -1}
              onClick={() => handleTabChange(tab.id)}
              onKeyDown={(e) => {
                let next: number | null = null;
                if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
                else if (e.key === "ArrowLeft")
                  next = (idx - 1 + tabs.length) % tabs.length;
                else if (e.key === "Home") next = 0;
                else if (e.key === "End") next = tabs.length - 1;
                if (next !== null) {
                  e.preventDefault();
                  handleTabChange(tabs[next].id);
                  document.getElementById(`saved-tab-${tabs[next].id}`)?.focus();
                }
              }}
              className={`px-3.5 py-2 min-h-[40px] rounded-full text-xs sm:text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                isSelected
                  ? "bg-violet-600 text-white shadow-sm"
                  : "bg-white dark:bg-zinc-900 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-zinc-800 hover:border-violet-400"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Saved Items Panel */}
      <div
        id="saved-tabpanel"
        role="tabpanel"
        aria-labelledby={`saved-tab-${activeTab}`}
        aria-live="polite"
      >
        {totalCount === 0 ? (
          <div className="text-center py-14 px-6 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center">
              <BookmarkIcon
                className="w-7 h-7 text-violet-600 dark:text-violet-400"
                aria-hidden="true"
              />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
              Your saved workspace is empty
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto mb-6">
              Click <strong>Save</strong> on any generated title, article abstract, or cover image preset to keep your best ideas organized in one place.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <Link
                href="/"
                className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition-colors text-center"
              >
                Generate Article Ideas
              </Link>
              <Link
                href="/tools/cover-image-generator"
                className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-white dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-gray-800 dark:text-gray-200 hover:border-violet-500 transition-colors text-center"
              >
                Create a Cover Image
              </Link>
            </div>
          </div>
        ) : !hasVisibleResults ? (
          <div className="text-center py-12 px-4 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800">
            <p className="text-sm font-medium text-gray-900 dark:text-white mb-2">
              No saved items match your current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setActiveTab("all");
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-violet-600 text-white hover:bg-violet-700"
            >
              Show all saved items
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Saved Titles */}
            {showTitles && filteredTitles.length > 0 && (
              <section aria-label="Saved article titles">
                <h2 className="text-base font-semibold text-gray-900 dark:text-white mb-3">
                  Saved Titles ({filteredTitles.length})
                </h2>
                <div className="space-y-3">
                  {filteredTitles.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-gray-900 dark:text-white break-words">
                            {item.title}
                          </h3>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-600 dark:text-gray-400 mt-1">
                            {item.topic && <span>Topic: {item.topic}</span>}
                            <span>Saved {formatShortDate(item.createdAt)}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            removeTitle(item.id);
                            toast.success("Removed from saved titles");
                          }}
                          aria-label={`Remove saved title ${item.title}`}
                          className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex-shrink-0"
                        >
                          <TrashIcon className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-2.5 border-t border-gray-100 dark:border-zinc-800">
                        <button
                          type="button"
                          onClick={() => copyText(item.title, "Title")}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium rounded-lg sm:rounded-md bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-zinc-700"
                        >
                          <ClipboardCopyIcon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                          Copy
                        </button>
                        <Link
                          href={`/tools/cover-image-generator?title=${encodeURIComponent(
                            item.title.slice(0, 200),
                          )}`}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium rounded-lg sm:rounded-md bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50"
                        >
                          <PhotographIcon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                          Create Cover
                        </Link>
                        <Link
                          href={`/tools/title-case?text=${encodeURIComponent(
                            item.title.slice(0, 300),
                          )}`}
                          className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium rounded-lg sm:rounded-md bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-zinc-700"
                        >
                          <MenuAlt2Icon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                          Format Case
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Saved Abstracts */}
            {showAbstracts && filteredAbstracts.length > 0 && (
              <section aria-label="Saved article abstracts">
                <h2 className="text-base font-semibold text-gray-900 dark:text-white mb-3">
                  Saved Abstracts ({filteredAbstracts.length})
                </h2>
                <div className="space-y-3">
                  {filteredAbstracts.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-gray-900 dark:text-white break-words">
                            {item.title}
                          </h3>
                          <p className="text-sm text-gray-700 dark:text-gray-300 mt-1.5 leading-relaxed whitespace-pre-line">
                            {item.abstract}
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                            Saved {formatShortDate(item.createdAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            removeAbstract(item.id);
                            toast.success("Removed saved abstract");
                          }}
                          aria-label={`Remove saved abstract for ${item.title}`}
                          className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex-shrink-0"
                        >
                          <TrashIcon className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-2.5 border-t border-gray-100 dark:border-zinc-800">
                        <button
                          type="button"
                          onClick={() => copyText(item.abstract, "Abstract")}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium rounded-lg sm:rounded-md bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-zinc-700"
                        >
                          <ClipboardCopyIcon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                          Copy Abstract
                        </button>
                        <Link
                          href={`/tools/word-counter?text=${encodeURIComponent(
                            item.abstract.slice(0, 1500),
                          )}`}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium rounded-lg sm:rounded-md bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-zinc-700"
                        >
                          <DocumentTextIcon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                          Word Counter
                        </Link>
                        <Link
                          href={`/tools/cover-image-generator?title=${encodeURIComponent(
                            item.title.slice(0, 200),
                          )}`}
                          className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium rounded-lg sm:rounded-md bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/50"
                        >
                          <PhotographIcon className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
                          Create Cover
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Saved Cover Presets */}
            {showCovers && filteredCovers.length > 0 && (
              <section aria-label="Saved cover image presets">
                <h2 className="text-base font-semibold text-gray-900 dark:text-white mb-3">
                  Saved Cover Presets ({filteredCovers.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredCovers.map((preset) => {
                    const merged = { ...DEFAULT_SETTINGS, ...preset.settings };
                    return (
                      <div
                        key={preset.id}
                        className="rounded-xl overflow-hidden bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 flex flex-col"
                      >
                        <div
                          className="h-28 p-4 flex flex-col justify-end"
                          style={{ background: getGradientCSS(merged) }}
                        >
                          <p
                            className="text-sm font-bold line-clamp-2"
                            style={{ color: merged.textColor }}
                          >
                            {preset.title || preset.name}
                          </p>
                        </div>
                        <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                              {preset.name}
                            </h3>
                            <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                              Saved {formatShortDate(preset.createdAt)}
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <Link
                              href={`/tools/cover-image-generator?preset=${encodeURIComponent(
                                preset.id,
                              )}`}
                              className="flex-1 text-center px-3 py-1.5 text-xs font-semibold rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition-colors"
                            >
                              Open in Editor
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                removeCoverPreset(preset.id);
                                toast.success("Cover preset removed");
                              }}
                              aria-label={`Delete cover preset ${preset.name}`}
                              className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                            >
                              <TrashIcon className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        onConfirm={() => {
          clearWorkspace();
          toast.success("Saved workspace cleared");
        }}
        title="Clear saved workspace?"
        message="This will remove all saved titles, abstracts, and cover image presets from this browser. Consider exporting a JSON backup first."
        confirmLabel="Clear all"
      />
    </DashboardLayout>
  );
}
