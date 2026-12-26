import { useState, useMemo, useRef } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import {
  ClipboardCopyIcon,
  DocumentDuplicateIcon,
  ShareIcon,
  RefreshIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  PhotographIcon,
  DocumentTextIcon,
  BookmarkIcon,
} from "@heroicons/react/outline";
import { BookmarkIcon as BookmarkSolidIcon } from "@heroicons/react/solid";
import { useTranslation } from "@/hooks/useTranslation";
import { useDismiss } from "@/hooks/useDismiss";
import { useSavedWorkspace } from "@/hooks/useSavedWorkspace";

interface AbstractDisplayProps {
  abstract: string;
  title: string;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
}

export default function AbstractDisplay({
  abstract,
  title,
  onRegenerate,
  isRegenerating = false,
}: AbstractDisplayProps) {
  const { t } = useTranslation();
  const { isAbstractSaved, toggleSaveAbstract } = useSavedWorkspace();
  const [isExpanded, setIsExpanded] = useState(true);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const shareButtonRef = useRef<HTMLButtonElement>(null);
  const shareContainerRef = useRef<HTMLDivElement>(null);

  // Close share menu on outside click / Escape (focus returns to trigger)
  useDismiss(shareContainerRef, showShareMenu, () => setShowShareMenu(false), {
    returnFocusRef: shareButtonRef,
  });

  // Clean the abstract text
  const cleanAbstract = useMemo(() => {
    return abstract.replace(/^["']|["']$/g, "").trim();
  }, [abstract]);

  // Parse abstract into paragraphs
  const paragraphs = useMemo(() => {
    // Split by double newlines or single newlines
    const parts = cleanAbstract
      .split(/\n\n|\n/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    // If no natural breaks, try to split into logical chunks
    if (parts.length === 1 && cleanAbstract.length > 300) {
      const sentences = cleanAbstract.match(/[^.!?]+[.!?]+/g) || [
        cleanAbstract,
      ];
      const chunks: string[] = [];
      let currentChunk = "";

      sentences.forEach((sentence) => {
        if (
          currentChunk.length + sentence.length > 200 &&
          currentChunk.length > 0
        ) {
          chunks.push(currentChunk.trim());
          currentChunk = sentence;
        } else {
          currentChunk += sentence;
        }
      });

      if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
      }

      return chunks.length > 1 ? chunks : parts;
    }

    return parts;
  }, [cleanAbstract]);

  // Calculate stats
  const stats = useMemo(() => {
    const words = cleanAbstract.split(/\s+/).filter((w) => w.length > 0);
    const wordCount = words.length;
    const charCount = cleanAbstract.length;
    const readingTime = Math.max(1, Math.ceil(wordCount / 200)); // ~200 WPM

    return { wordCount, charCount, readingTime };
  }, [cleanAbstract]);

  // Copy handlers
  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(cleanAbstract);
      toast.success(t("success.abstractCopied"));
    } catch (err) {
      toast.error(t("errors.copyFailed"));
    }
  };

  const handleCopyMarkdown = async () => {
    const markdown = `## Abstract: ${title}\n\n${paragraphs.join("\n\n")}`;
    try {
      await navigator.clipboard.writeText(markdown);
      toast.success(t("success.markdownCopied"));
    } catch (err) {
      toast.error(t("errors.copyFailed"));
    }
  };

  // Share handlers
  const shareOnTwitter = () => {
    const text = `📝 ${title}\n\n${cleanAbstract.slice(0, 200)}${
      cleanAbstract.length > 200 ? "…" : ""
    }`;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      text,
    )}&url=${encodeURIComponent("https://www.articleideagenerator.com")}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setShowShareMenu(false);
  };

  const shareOnLinkedIn = () => {
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
      "https://www.articleideagenerator.com",
    )}`;
    window.open(url, "_blank", "noopener,noreferrer");
    setShowShareMenu(false);
  };

  return (
    <div className="w-full bg-white dark:bg-dark-card rounded-xl border border-zinc-200 dark:border-dark-border shadow-sm">
      {/* Header */}
      <div className="px-3 sm:px-4 py-3 rounded-t-xl bg-zinc-50 dark:bg-zinc-900/60 border-b border-zinc-200 dark:border-dark-border">
        <div className="flex items-start justify-between gap-2 sm:gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <DocumentTextIcon
              className="w-5 h-5 text-violet-600 dark:text-violet-400 flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">
                Abstract
              </p>
              <h3 className="font-semibold text-gray-900 dark:text-zinc-100 text-sm sm:text-base leading-tight line-clamp-2 break-words">
                {title}
              </h3>
            </div>
          </div>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 rounded-lg hover:bg-white/50 dark:hover:bg-zinc-800 transition-colors flex-shrink-0 active:scale-95 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label={isExpanded ? "Collapse abstract" : "Expand abstract"}
            aria-expanded={isExpanded}
          >
            {isExpanded ? (
              <ChevronUpIcon className="w-5 h-5 text-gray-500" aria-hidden="true" />
            ) : (
              <ChevronDownIcon className="w-5 h-5 text-gray-500" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Content */}
      <div
        className={`transition-[max-height,opacity] duration-300 ease-in-out ${
          isExpanded
            ? "max-h-[2000px] opacity-100 overflow-visible"
            : "max-h-0 opacity-0 overflow-hidden"
        }`}
      >
        <div className="p-3 sm:p-4 md:p-5 overflow-y-auto max-h-[400px]">
          <div className="space-y-3">
            {paragraphs.map((paragraph, index) => (
              <p
                key={index}
                className="text-gray-700 dark:text-zinc-300 text-sm sm:text-base leading-relaxed break-words"
              >
                {paragraph}
              </p>
            ))}
          </div>
        </div>

        {/* Stats Bar */}
        <div className="px-3 sm:px-4 py-2 bg-zinc-50 dark:bg-dark-card/50 border-t border-zinc-200 dark:border-dark-border">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600 dark:text-gray-400 tabular-nums">
            <span>{stats.wordCount} words</span>
            <span>{stats.charCount} chars</span>
            <span>{stats.readingTime} min read</span>
          </div>
        </div>

        {/* Action Buttons — symmetric labeled 2-column grid on mobile, inline bar on desktop */}
        <div className="px-3 sm:px-4 py-3 border-t border-zinc-200 dark:border-dark-border bg-zinc-50/50 dark:bg-dark-card/30 rounded-b-xl">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2">
            {/* Copy Text */}
            <button
              type="button"
              onClick={handleCopyText}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors active:scale-95 min-h-[40px] sm:min-h-[38px]"
              aria-label="Copy text"
            >
              <ClipboardCopyIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>Copy</span>
            </button>

            {/* Copy Markdown */}
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors active:scale-95 min-h-[40px] sm:min-h-[38px]"
              aria-label="Copy as Markdown"
            >
              <DocumentDuplicateIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span>Copy MD</span>
            </button>

            {/* Save Abstract to Workspace */}
            {(() => {
              const saved = isAbstractSaved(title, cleanAbstract);
              return (
                <button
                  type="button"
                  onClick={() => {
                    const nowSaved = toggleSaveAbstract(title, cleanAbstract);
                    toast.success(
                      nowSaved
                        ? "Abstract saved to Workspace!"
                        : "Removed from Saved Workspace",
                    );
                  }}
                  aria-pressed={saved}
                  aria-label={saved ? "Saved to workspace" : "Save abstract to workspace"}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors active:scale-95 min-h-[40px] sm:min-h-[38px] ${
                    saved
                      ? "text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/30 border-violet-300 dark:border-violet-700"
                      : "text-gray-700 dark:text-gray-200 bg-white dark:bg-dark-card border-zinc-200 dark:border-dark-border hover:bg-zinc-50 dark:hover:bg-zinc-700"
                  }`}
                >
                  {saved ? (
                    <BookmarkSolidIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                  ) : (
                    <BookmarkIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                  )}
                  <span>{saved ? "Saved" : "Save"}</span>
                </button>
              );
            })()}

            {/* Share Dropdown */}
            <div className="relative" ref={shareContainerRef}>
              <button
                type="button"
                ref={shareButtonRef}
                onClick={() => setShowShareMenu(!showShareMenu)}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors active:scale-95 min-h-[40px] sm:min-h-[38px]"
                aria-label="Share"
                aria-expanded={showShareMenu}
              >
                <ShareIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                <span>Share</span>
              </button>

              {showShareMenu && (
                <div className="absolute bottom-full right-0 mb-2 w-full min-w-[152px] sm:w-44 bg-white dark:bg-dark-card rounded-lg shadow-lg border border-zinc-200 dark:border-dark-border py-1 z-20">
                  <button
                    type="button"
                    onClick={shareOnTwitter}
                    className="w-full px-4 py-2.5 sm:py-2 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 active:bg-zinc-200 dark:active:bg-zinc-600 flex items-center gap-2"
                  >
                    <svg
                      className="w-4 h-4 flex-shrink-0"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                    Twitter / X
                  </button>
                  <button
                    type="button"
                    onClick={shareOnLinkedIn}
                    className="w-full px-4 py-2.5 sm:py-2 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-zinc-100 dark:hover:bg-zinc-700 active:bg-zinc-200 dark:active:bg-zinc-600 flex items-center gap-2"
                  >
                    <svg
                      className="w-4 h-4 flex-shrink-0"
                      fill="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                    </svg>
                    LinkedIn
                  </button>
                </div>
              )}
            </div>

            {/* Create Cover Image Handoff */}
            <Link
              href={`/tools/cover-image-generator?title=${encodeURIComponent(
                title.slice(0, 200),
              )}`}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/25 border border-violet-200 dark:border-violet-800/70 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-900/45 transition-colors min-h-[40px] sm:min-h-[38px]"
              aria-label="Create cover image with this title"
            >
              <PhotographIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span className="truncate">Cover Image</span>
            </Link>

            {/* Analyze in Word Counter Handoff */}
            <Link
              href={`/tools/word-counter?text=${encodeURIComponent(
                cleanAbstract.slice(0, 1500),
              )}`}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 dark:text-gray-200 bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors min-h-[40px] sm:min-h-[38px]"
              aria-label="Analyze abstract in Word Counter"
            >
              <DocumentTextIcon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              <span className="truncate">Word Counter</span>
            </Link>

            {/* Regenerate Button */}
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                disabled={isRegenerating}
                className="col-span-2 sm:col-span-1 sm:ml-auto flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/30 border border-violet-200 dark:border-violet-800 rounded-lg hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 min-h-[40px] sm:min-h-[38px]"
                aria-label={isRegenerating ? "Regenerating" : "Regenerate"}
              >
                <RefreshIcon
                  className={`w-4 h-4 flex-shrink-0 ${
                    isRegenerating ? "animate-spin" : ""
                  }`}
                  aria-hidden="true"
                />
                <span>{isRegenerating ? "Regenerating…" : "Regenerate"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Collapsed State Preview */}
      {!isExpanded && (
        <button
          className="w-full px-3 sm:px-4 py-3 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors text-left active:bg-zinc-100 dark:active:bg-zinc-800"
          onClick={() => setIsExpanded(true)}
          aria-label="Expand abstract"
        >
          <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2 break-words">
            {cleanAbstract}
          </p>
          <p className="text-xs text-violet-500 dark:text-violet-400 mt-2 font-medium">
            Tap to expand ↓
          </p>
        </button>
      )}
    </div>
  );
}
