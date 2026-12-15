import { useState, useCallback, useRef, useEffect } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { Space_Grotesk } from "@next/font/google";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "react-hot-toast";
import { Header, Footer } from "@/components";
import { RelatedTools } from "@/components/tools";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { useTranslation } from "@/hooks/useTranslation";
import { useAuth } from "@/contexts";
import { SITE_URL, SITE_NAME, LOCALE_MAP } from "@/lib/constants";
import { trackToolUsage } from "@/lib/gtag";
import {
  generateShortCode,
  saveLocalShortUrl,
  deleteLocalShortUrl,
  getLocalShortUrls,
  getLocalClickEvents,
  SHORT_URL_BASE,
} from "@/lib/analytics";
import { calculateAnalytics } from "@/lib/analytics/utils";
import { isValidUrl, extractTitleFromUrl } from "@/lib/shared/detection";
import type { LocalShortUrl } from "@/types/analytics";
import {
  ClipboardCopyIcon,
  TrashIcon,
  CheckIcon,
  LinkIcon,
  ExternalLinkIcon,
  QrcodeIcon,
  ClockIcon,
  XIcon,
  ChartBarIcon,
} from "@heroicons/react/outline";

// ============================================================================
// Constants
// ============================================================================

const spaceGrotesk = Space_Grotesk({
  weight: "700",
  display: "swap",
  subsets: ["latin"],
});

const MAX_HISTORY_ITEMS = 10;
const HISTORY_STORAGE_KEY = "url-shortener-history";

// ============================================================================
// Types
// ============================================================================

interface ShortenedUrl {
  id: string;
  originalUrl: string;
  shortUrl: string;
  createdAt: number;
  clicks?: number;
  source?: "local" | "supabase";
}

interface HistoryItem extends ShortenedUrl {}

// ============================================================================
// Utility Functions
// ============================================================================

function generateId(): string {
  return Math.random().toString(36).substring(2, 10);
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function truncateUrl(
  url: string | undefined | null,
  maxLength: number = 50,
): string {
  if (!url) return "";
  if (url.length <= maxLength) return url;
  return url.substring(0, maxLength - 1) + "…";
}

// ============================================================================
// API Functions
// ============================================================================

// Create a short URL with aig.link domain
function createTrackedShortUrl(
  originalUrl: string,
  title?: string,
): LocalShortUrl {
  const code = generateShortCode();
  const shortUrl: LocalShortUrl = {
    id: code,
    code,
    originalUrl,
    shortUrl: `${SHORT_URL_BASE}/${code}`,
    title: title || extractTitleFromUrl(originalUrl),
    createdAt: new Date().toISOString(),
    clicks: 0,
  };

  saveLocalShortUrl(shortUrl);
  return shortUrl;
}

// ============================================================================
// Components
// ============================================================================

interface HistoryItemCardProps {
  item: HistoryItem;
  onCopy: (url: string) => void;
  onDelete: (id: string) => void;
  onGenerateQr: (url: string) => void;
  onViewAnalytics?: (item: HistoryItem) => void;
  t: (key: string) => string;
}

function HistoryItemCard({
  item,
  onCopy,
  onDelete,
  onGenerateQr,
  onViewAnalytics,
  t,
}: HistoryItemCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    onCopy(item.shortUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-gray-50 dark:bg-dark-card/50 rounded-xl border border-gray-100 dark:border-dark-border"
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <a
            href={item.shortUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-violet-600 dark:text-violet-400 font-medium hover:underline flex items-center gap-1.5"
          >
            {item.shortUrl}
            <ExternalLinkIcon
              className="w-3.5 h-3.5 flex-shrink-0"
              aria-hidden="true"
            />
          </a>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 truncate mt-1">
          {truncateUrl(item.originalUrl, 60)}
        </p>
        <div className="flex items-center gap-3 mt-1">
          <p className="text-xs text-gray-400 dark:text-gray-500 flex items-center gap-1">
            <ClockIcon className="w-3 h-3" aria-hidden="true" />
            {formatDate(item.createdAt)}
          </p>
          {typeof item.clicks === "number" && (
            <p className="text-xs tabular-nums text-gray-400 dark:text-gray-500 flex items-center gap-1">
              <ChartBarIcon className="w-3 h-3" aria-hidden="true" />
              {item.clicks} {item.clicks === 1 ? "click" : "clicks"}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] text-sm bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-colors"
          aria-label={
            copied
              ? t("tools.urlShortener.copied")
              : t("tools.urlShortener.copy")
          }
          title={t("tools.urlShortener.copy")}
        >
          {copied ? (
            <CheckIcon className="w-4 h-4 text-green-500" aria-hidden="true" />
          ) : (
            <ClipboardCopyIcon
              className="w-4 h-4 text-gray-500 dark:text-gray-400"
              aria-hidden="true"
            />
          )}
          <span className="hidden sm:inline">
            {copied
              ? t("tools.urlShortener.copied")
              : t("tools.urlShortener.copy")}
          </span>
        </button>

        {/* Only show Stats button for local items - Supabase items should use dashboard analytics */}
        {onViewAnalytics && item.source !== "supabase" && (
          <button
            onClick={() => onViewAnalytics(item)}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] text-sm bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-colors"
            aria-label="View analytics"
            title="View analytics"
          >
            <ChartBarIcon className="w-4 h-4 text-cyan-500" aria-hidden="true" />
            <span className="hidden sm:inline">Stats</span>
          </button>
        )}

        <button
          onClick={() => onGenerateQr(item.shortUrl)}
          className="flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] text-sm bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-colors"
          aria-label={t("tools.urlShortener.generateQr")}
          title={t("tools.urlShortener.generateQr")}
        >
          <QrcodeIcon
            className="w-4 h-4 text-gray-500 dark:text-gray-400"
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {t("tools.urlShortener.qrCode")}
          </span>
        </button>

        <button
          onClick={() => onDelete(item.id)}
          className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-400 hover:text-red-500 transition-colors"
          aria-label={t("tools.urlShortener.delete")}
          title={t("tools.urlShortener.delete")}
        >
          <XIcon className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
}

// Analytics Modal Component
interface AnalyticsModalProps {
  item: HistoryItem;
  onClose: () => void;
}

function AnalyticsModal({ item, onClose }: AnalyticsModalProps) {
  const [clickEvents, setClickEvents] = useState<
    import("@/types/analytics").ClickEvent[]
  >([]);
  const [analytics, setAnalytics] = useState<
    import("@/types/analytics").AnalyticsSummary | null
  >(null);
  const [sourceStats, setSourceStats] = useState<{
    direct: number;
    qr: number;
  }>({ direct: 0, qr: 0 });

  useEffect(() => {
    // Load click events for this URL
    const events = getLocalClickEvents(item.id);
    setClickEvents(events);
    if (events.length > 0) {
      setAnalytics(calculateAnalytics(events));
      // Calculate source breakdown
      const qrClicks = events.filter(
        (e: import("@/types/analytics").ClickEvent) => e.sourceType === "qr",
      ).length;
      setSourceStats({
        direct: events.length - qrClicks,
        qr: qrClicks,
      });
    }
  }, [item.id]);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Link Analytics"
      hideTitle
      maxWidthClassName="max-w-2xl"
      className="!p-0 overflow-hidden"
    >
      <div>
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-dark-border">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-100 dark:bg-cyan-900/30 rounded-lg">
              <ChartBarIcon
                className="w-5 h-5 text-cyan-600 dark:text-cyan-400"
                aria-hidden="true"
              />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Link Analytics
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 truncate max-w-xs">
                {item.shortUrl}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close analytics"
            className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
          >
            <XIcon className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {analytics ? (
            <div className="space-y-6">
              {/* Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 bg-gray-50 dark:bg-dark-card/50 rounded-xl text-center">
                  <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
                    {analytics.totalClicks}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Total Clicks
                  </p>
                </div>
                <div className="p-4 bg-gray-50 dark:bg-dark-card/50 rounded-xl text-center">
                  <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
                    {analytics.uniqueVisitors}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Unique Visitors
                  </p>
                </div>
                <div className="p-4 bg-gray-50 dark:bg-dark-card/50 rounded-xl text-center">
                  <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
                    {analytics.clicksToday}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Today
                  </p>
                </div>
                <div className="p-4 bg-gray-50 dark:bg-dark-card/50 rounded-xl text-center">
                  <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
                    {analytics.clicksLast7Days}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Last 7 Days
                  </p>
                </div>
              </div>

              {/* Source Breakdown */}
              {(sourceStats.qr > 0 || sourceStats.direct > 0) && (
                <div>
                  <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
                    Click Sources
                  </h4>
                  <div className="flex gap-4">
                    <div className="flex-1 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                      <div className="flex items-center gap-2">
                        <LinkIcon
                          className="w-4 h-4 text-blue-500"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
                          Direct Links
                        </span>
                      </div>
                      <p className="text-xl font-bold tabular-nums text-blue-600 dark:text-blue-400 mt-1">
                        {sourceStats.direct}
                      </p>
                    </div>
                    <div className="flex-1 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                      <div className="flex items-center gap-2">
                        <QrcodeIcon
                          className="w-4 h-4 text-purple-500"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium text-purple-700 dark:text-purple-300">
                          QR Scans
                        </span>
                      </div>
                      <p className="text-xl font-bold tabular-nums text-purple-600 dark:text-purple-400 mt-1">
                        {sourceStats.qr}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Recent Clicks */}
              {clickEvents.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-gray-900 dark:text-white mb-3">
                    Recent Clicks
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto overscroll-contain">
                    {clickEvents.slice(0, 10).map((event, index) => (
                      <div
                        key={event.id || index}
                        className="flex items-center justify-between p-3 bg-gray-50 dark:bg-dark-card/50 rounded-lg text-sm"
                      >
                        <div className="flex items-center gap-3">
                          {event.sourceType === "qr" && (
                            <span className="px-1.5 py-0.5 text-xs font-medium bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded">
                              QR
                            </span>
                          )}
                          <span className="text-gray-500 dark:text-gray-400">
                            {event.country || "Unknown"}
                          </span>
                          <span className="text-gray-400 dark:text-gray-500">
                            •
                          </span>
                          <span className="text-gray-500 dark:text-gray-400 capitalize">
                            {event.deviceType || "unknown"}
                          </span>
                          <span className="text-gray-400 dark:text-gray-500">
                            •
                          </span>
                          <span className="text-gray-500 dark:text-gray-400">
                            {event.browser || "Unknown"}
                          </span>
                        </div>
                        <span className="text-xs text-gray-400 dark:text-gray-500">
                          {new Date(event.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 dark:bg-dark-card/50 flex items-center justify-center">
                <ChartBarIcon
                  className="w-8 h-8 text-gray-400"
                  aria-hidden="true"
                />
              </div>
              <p className="text-gray-600 dark:text-gray-300 mb-1">
                No clicks yet
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Share your link to start tracking analytics
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-gray-200 dark:border-dark-border bg-gray-50 dark:bg-dark-card/50">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Analytics are stored locally in your browser
          </p>
          <button
            onClick={onClose}
            className="px-4 py-2 min-h-[44px] bg-gray-200 dark:bg-dark-border text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-300 dark:hover:bg-dark-border/80 transition-colors text-sm font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================================
// Main Component
// ============================================================================

export default function UrlShortenerPage(): JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const { user, signInWithGoogle } = useAuth();
  const [url, setUrl] = useState("");
  const [shortUrl, setShortUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [error, setError] = useState("");
  const [showAnalytics, setShowAnalytics] = useState<HistoryItem | null>(null);
  const [showClearHistoryConfirm, setShowClearHistoryConfirm] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasTrackedUsage = useRef(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Load history from localStorage or Supabase
  useEffect(() => {
    const loadHistory = async () => {
      if (user) {
        // Load from Supabase for logged-in users
        setIsLoadingHistory(true);
        try {
          const response = await fetch("/api/urls");
          if (response.ok) {
            const { urls } = await response.json();
            // Use camelCase properties from API response
            const supabaseHistory: HistoryItem[] = urls.map((url: any) => ({
              id: url.id,
              originalUrl: url.originalUrl,
              shortUrl: url.shortUrl || `${SHORT_URL_BASE}/${url.code}`,
              createdAt: new Date(url.createdAt).getTime(),
              clicks: url.totalClicks || 0,
              source: "supabase" as const,
            }));
            setHistory(supabaseHistory);
          }
        } catch (err) {
          console.error("Failed to load URLs from Supabase:", err);
        } finally {
          setIsLoadingHistory(false);
        }
      } else {
        // Load from localStorage for anonymous users
        try {
          const stored = localStorage.getItem(HISTORY_STORAGE_KEY);
          if (stored) {
            const historyItems: HistoryItem[] = JSON.parse(stored);

            // Sync click counts from tracked URL storage
            const trackedUrls = getLocalShortUrls();
            const syncedHistory = historyItems.map((item) => {
              const tracked = trackedUrls.find((t) => t.id === item.id);
              if (tracked) {
                return {
                  ...item,
                  clicks: tracked.clicks,
                  source: "local" as const,
                };
              }
              return { ...item, source: "local" as const };
            });

            setHistory(syncedHistory);

            // Save synced history back
            localStorage.setItem(
              HISTORY_STORAGE_KEY,
              JSON.stringify(syncedHistory),
            );
          }
        } catch {
          // Ignore localStorage errors
        }
      }
    };

    loadHistory();
  }, [user]);

  // Save history to localStorage
  const saveHistory = useCallback((items: HistoryItem[]) => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const handleShorten = async () => {
    // Validate URL
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setError(t("tools.urlShortener.errorEmpty"));
      inputRef.current?.focus();
      return;
    }

    // Add protocol if missing
    let normalizedUrl = trimmedUrl;
    if (
      !trimmedUrl.startsWith("http://") &&
      !trimmedUrl.startsWith("https://")
    ) {
      normalizedUrl = "https://" + trimmedUrl;
    }

    if (!isValidUrl(normalizedUrl)) {
      setError(t("tools.urlShortener.errorInvalid"));
      inputRef.current?.focus();
      return;
    }

    setError("");
    setIsLoading(true);
    setShortUrl("");

    // Track usage
    if (!hasTrackedUsage.current) {
      trackToolUsage("url_shortener", "shorten_url");
      hasTrackedUsage.current = true;
    }

    try {
      let shortened: string;
      let newItem: HistoryItem;

      // Try API first (works for everyone, associates with user if logged in)
      try {
        const response = await fetch("/api/urls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalUrl: normalizedUrl,
            title: extractTitleFromUrl(normalizedUrl),
          }),
        });

        if (response.ok) {
          const data = await response.json();
          shortened = data.shortUrl;

          newItem = {
            id: data.id,
            originalUrl: normalizedUrl,
            shortUrl: shortened,
            createdAt: Date.now(),
            clicks: 0,
            source: user ? "supabase" : "local",
          };
        } else {
          throw new Error("API unavailable");
        }
      } catch {
        // Fallback to local creation if API fails
        const trackedUrl = createTrackedShortUrl(normalizedUrl);
        shortened = trackedUrl.shortUrl;

        newItem = {
          id: trackedUrl.id,
          originalUrl: normalizedUrl,
          shortUrl: shortened,
          createdAt: Date.now(),
          clicks: 0,
          source: "local",
        };
      }

      const newHistory = [newItem, ...history].slice(0, MAX_HISTORY_ITEMS);
      setHistory(newHistory);

      // Save to localStorage for non-logged-in users
      if (!user) {
        saveHistory(newHistory);
      }

      setShortUrl(shortened);
      toast.success(t("tools.urlShortener.successMessage"));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : t("tools.urlShortener.errorGeneric");
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = useCallback(
    async (urlToCopy: string) => {
      try {
        await navigator.clipboard.writeText(urlToCopy);
        setCopied(true);
        toast.success(t("tools.urlShortener.copiedMessage"));
        setTimeout(() => setCopied(false), 2000);
      } catch {
        toast.error(t("tools.urlShortener.copyError"));
      }
    },
    [t],
  );

  const handleCopyShortUrl = () => {
    if (shortUrl) handleCopy(shortUrl);
  };

  const handleClear = () => {
    setUrl("");
    setShortUrl("");
    setError("");
    inputRef.current?.focus();
  };

  const handleDeleteHistoryItem = async (id: string) => {
    const item = history.find((h) => h.id === id);

    if (item?.source === "supabase" && user) {
      // Delete via API for Supabase items - use id instead of code
      try {
        const response = await fetch(`/api/urls?id=${item.id}`, {
          method: "DELETE",
        });

        if (!response.ok) {
          throw new Error("Failed to delete URL");
        }
      } catch (err) {
        toast.error("Failed to delete link");
        return;
      }
    } else {
      // Delete from local storage
      deleteLocalShortUrl(id);
    }

    const newHistory = history.filter((item) => item.id !== id);
    setHistory(newHistory);

    if (!user) {
      saveHistory(newHistory);
    }

    toast.success(t("tools.urlShortener.deletedMessage"));
  };

  const handleClearHistory = async () => {
    if (user) {
      // Delete all Supabase URLs using id instead of code
      for (const item of history) {
        if (item.source === "supabase") {
          try {
            await fetch(`/api/urls?id=${item.id}`, { method: "DELETE" });
          } catch {
            // Continue with other deletions
          }
        }
      }
    } else {
      // Clear all local tracked links
      history.forEach((item) => {
        deleteLocalShortUrl(item.id);
      });
    }

    setHistory([]);

    if (!user) {
      saveHistory([]);
    }

    toast.success(t("tools.urlShortener.historyCleared"));
  };

  const handleViewAnalytics = (item: HistoryItem) => {
    setShowAnalytics(item);
  };

  const handleGenerateQr = (shortUrl: string) => {
    // Navigate to QR code generator with pre-filled URL
    // Add ?source=qr to the short URL so we can track QR code scans vs direct clicks
    const qrTrackingUrl = shortUrl.includes("?")
      ? `${shortUrl}&source=qr`
      : `${shortUrl}?source=qr`;
    router.push(
      `/tools/qr-code-generator?url=${encodeURIComponent(qrTrackingUrl)}`,
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoading) {
      handleShorten();
    }
  };

  // SEO
  const { locale: currentLocale, locales, defaultLocale } = router;
  const pageUrl =
    currentLocale === defaultLocale
      ? `${SITE_URL}/tools/url-shortener`
      : `${SITE_URL}/${currentLocale}/tools/url-shortener`;

  const ogLocale = LOCALE_MAP[currentLocale || "en"] || "en_US";

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-br from-white to-gray-50 dark:from-dark-bg dark:to-darkOffset">
      <Head>
        <title>{t("tools.urlShortener.pageTitle")}</title>
        <meta
          name="description"
          content={t("tools.urlShortener.pageDescription")}
        />
        <meta
          name="keywords"
          content="url shortener, link shortener, shorten url, short link, tiny url, link compressor, free url shortener, custom short links, link analytics, click tracking, url analytics, link management, qr code generator"
        />
        <link rel="canonical" href={pageUrl} />

        {/* Open Graph */}
        <meta property="og:title" content={t("tools.urlShortener.pageTitle")} />
        <meta
          property="og:description"
          content={t("tools.urlShortener.pageDescription")}
        />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SITE_NAME} />
        <meta property="og:locale" content={ogLocale} />
        <meta property="og:image" content={`${SITE_URL}/og-image.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content={t("tools.urlShortener.pageTitle")}
        />
        <meta
          name="twitter:description"
          content={t("tools.urlShortener.pageDescription")}
        />
        <meta name="twitter:image" content={`${SITE_URL}/og-image.png`} />

        {/* Alternate languages */}
        {locales?.map((locale) => (
          <link
            key={locale}
            rel="alternate"
            hrefLang={locale}
            href={
              locale === defaultLocale
                ? `${SITE_URL}/tools/url-shortener`
                : `${SITE_URL}/${locale}/tools/url-shortener`
            }
          />
        ))}
        <link rel="alternate" hrefLang="x-default" href={pageUrl} />

        {/* Schema.org WebApplication */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: t("tools.urlShortener.name"),
              description: t("tools.urlShortener.pageDescription"),
              url: pageUrl,
              applicationCategory: "UtilityApplication",
              operatingSystem: "Any",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "USD",
              },
              featureList: [
                "Free URL shortening with no limits",
                "No registration required for basic usage",
                "QR code generation for any shortened link",
                "Click analytics with geographic data",
                "Device and browser statistics",
                "Traffic source and referrer tracking",
                "UTM parameter support",
                "Dashboard for link management",
                "Sync links across devices when signed in",
                "Local link history saved in browser",
                "One-click copy to clipboard",
                "Clean, professional short URLs",
                "Works with any valid URL",
                "Mobile-friendly responsive design",
              ],
            }),
          }}
        />

        {/* FAQ Schema */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: [
                {
                  "@type": "Question",
                  name: "Is this URL shortener completely free?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes, URL shortening is 100% free with no hidden costs. Shorten unlimited URLs without signing up. For advanced features like detailed click analytics and link management dashboard, simply sign in with Google - also free.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Do shortened URLs expire?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Shortened URLs created through our service are permanent and do not expire. They will continue to redirect to the original URL as long as the shortening service remains operational.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Can I track clicks on my shortened URLs?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes! Sign in with Google to access detailed click analytics including total clicks, unique visitors, geographic location (country/city), device types, browsers, operating systems, traffic sources, and referrers. You can also track UTM parameters for marketing campaigns.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Is it safe to click on shortened URLs?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "While our tool creates safe redirects, always be cautious with shortened links from unknown sources. Our tool doesn't scan destination URLs for malware, so only shorten URLs you trust.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Can I generate a QR code for my short URL?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Yes! Every shortened URL includes a QR code option. Click the QR code icon next to your short link to generate and download a QR code instantly.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Why should I shorten URLs?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Short URLs are easier to share, look cleaner in posts and messages, are easier to type from print materials, and don't break in emails or SMS. They're especially useful for social media with character limits.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Is there a limit to how many URLs I can shorten?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "There's no limit. Shorten as many URLs as you need. Your recent links are saved locally in your browser. Sign in with Google to sync your links across devices and never lose them.",
                  },
                },
                {
                  "@type": "Question",
                  name: "Can I customize my short URL?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Our tool uses trusted shortening services that generate random short codes. For custom branded short links (like yourname.link/page), you would need a dedicated URL shortening service with custom domain support.",
                  },
                },
              ],
            }),
          }}
        />

        {/* HowTo Schema */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "HowTo",
              name: "How to Shorten a URL",
              description:
                "Learn how to shorten long URLs into clean, shareable links using our free tool.",
              step: [
                {
                  "@type": "HowToStep",
                  name: "Paste your URL",
                  text: "Copy the long URL you want to shorten and paste it into the input field. Make sure it includes http:// or https://.",
                  position: 1,
                },
                {
                  "@type": "HowToStep",
                  name: "Click Shorten",
                  text: "Click the 'Shorten URL' button. The tool will create a shortened version using a reliable shortening service.",
                  position: 2,
                },
                {
                  "@type": "HowToStep",
                  name: "Copy your short link",
                  text: "Your new short URL appears below. Click the copy button to copy it to your clipboard instantly.",
                  position: 3,
                },
                {
                  "@type": "HowToStep",
                  name: "Generate QR code (optional)",
                  text: "Click the QR code icon to generate a scannable QR code for your short link, perfect for print materials.",
                  position: 4,
                },
              ],
            }),
          }}
        />
      </Head>

      <Header />

      <main
        id="main-content"
        className="flex flex-col items-center w-full flex-1 px-4 sm:px-6 lg:px-8 pt-2 sm:pt-4 pb-8 max-w-7xl mx-auto"
      >
        {/* Breadcrumb */}
        <nav className="w-full max-w-3xl mb-4" aria-label="Breadcrumb">
          <ol className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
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
            <li className="text-gray-900 dark:text-white font-medium">
              {t("tools.urlShortener.name")}
            </li>
          </ol>
        </nav>

        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-6 sm:mb-8 w-full max-w-3xl"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded-full text-xs font-medium mb-4">
            <LinkIcon className="w-3.5 h-3.5" aria-hidden="true" />
            {t("tools.urlShortener.badge")}
          </div>

          <h1
            className={`text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-3 sm:mb-4 ${spaceGrotesk.className}`}
          >
            {t("tools.urlShortener.title")}
          </h1>

          <p className="text-base sm:text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
            {t("tools.urlShortener.subtitle")}
          </p>
        </motion.div>

        {/* Main Content */}
        <div className="w-full max-w-3xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="bg-white dark:bg-dark-card rounded-2xl border border-gray-200 dark:border-dark-border shadow-sm overflow-hidden"
          >
            {/* Input Section */}
            <div className="p-6">
              {/* Feature badge */}
              <div className="flex items-center justify-center mb-4">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-cyan-50 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-300 rounded-full text-xs font-medium">
                  <LinkIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  Free URL shortening • Sign in for analytics
                </div>
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex flex-col sm:flex-row gap-3"
              >
                <div className="flex-1 relative">
                  <label htmlFor="url-input" className="sr-only">
                    {t("tools.urlShortener.placeholder")}
                  </label>
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <LinkIcon className="h-5 w-5 text-gray-400" aria-hidden="true" />
                  </div>
                  <input
                    ref={inputRef}
                    id="url-input"
                    name="url"
                    type="url"
                    autoComplete="url"
                    spellCheck={false}
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setError("");
                    }}
                    placeholder={t("tools.urlShortener.placeholder")}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "url-error" : undefined}
                    className={`w-full pl-11 pr-10 py-3 bg-gray-50 dark:bg-dark-card/50 border rounded-xl text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-colors ${
                      error
                        ? "border-red-300 dark:border-red-500"
                        : "border-gray-200 dark:border-dark-border"
                    }`}
                  />
                  {url && (
                    <button
                      type="button"
                      onClick={handleClear}
                      aria-label="Clear URL input"
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                    >
                      <TrashIcon className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-6 py-3 bg-violet-600 text-white font-medium rounded-xl hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 min-w-[100px] sm:min-w-[140px]"
                >
                  {isLoading ? (
                    <>
                      <svg
                        className="animate-spin h-5 w-5"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                      </svg>
                      {t("tools.urlShortener.shortening")}
                    </>
                  ) : (
                    t("tools.urlShortener.shorten")
                  )}
                </button>
              </form>

              {/* Error message */}
              <div aria-live="polite">
                {error && (
                  <motion.p
                    id="url-error"
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-2 text-sm text-red-500"
                  >
                    {error}
                  </motion.p>
                )}
              </div>
            </div>

            {/* Result Section */}
            <AnimatePresence>
              {shortUrl && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="border-t border-gray-200 dark:border-dark-border bg-gradient-to-r from-violet-50 to-purple-50 dark:from-violet-900/10 dark:to-purple-900/10"
                >
                  <div className="p-6">
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">
                      {t("tools.urlShortener.yourShortUrl")}
                    </p>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="flex-1 flex items-center gap-2 px-4 py-3 bg-white dark:bg-dark-card rounded-xl border border-gray-200 dark:border-dark-border">
                        <a
                          href={shortUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 text-violet-600 dark:text-violet-400 font-medium hover:underline truncate"
                        >
                          {shortUrl}
                        </a>
                        <ExternalLinkIcon
                          className="w-4 h-4 text-gray-400 flex-shrink-0"
                          aria-hidden="true"
                        />
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={handleCopyShortUrl}
                          className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-3 bg-violet-600 text-white font-medium rounded-xl hover:bg-violet-700 transition-colors"
                        >
                          {copied ? (
                            <CheckIcon className="w-5 h-5" aria-hidden="true" />
                          ) : (
                            <ClipboardCopyIcon
                              className="w-5 h-5"
                              aria-hidden="true"
                            />
                          )}
                          {copied
                            ? t("tools.urlShortener.copied")
                            : t("tools.urlShortener.copy")}
                        </button>

                        <button
                          onClick={() => handleGenerateQr(shortUrl)}
                          className="flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 dark:bg-dark-card text-gray-700 dark:text-gray-300 font-medium rounded-xl hover:bg-gray-200 dark:hover:bg-dark-border transition-colors border border-gray-200 dark:border-dark-border"
                          aria-label={t("tools.urlShortener.generateQr")}
                          title={t("tools.urlShortener.generateQr")}
                        >
                          <QrcodeIcon className="w-5 h-5" aria-hidden="true" />
                          <span className="hidden sm:inline">
                            {t("tools.urlShortener.qrCode")}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Sign-in prompt for analytics (only shown to anonymous users) */}
          {!user && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="mt-6 p-4 bg-gradient-to-r from-cyan-50 to-blue-50 dark:from-cyan-900/20 dark:to-blue-900/20 border border-cyan-200 dark:border-cyan-800/30 rounded-xl"
            >
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white dark:bg-dark-card rounded-lg shadow-sm">
                    <ChartBarIcon className="w-6 h-6 text-cyan-600 dark:text-cyan-400" />
                  </div>
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">
                      Want detailed analytics?
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      Sign in to track clicks, see visitor locations, and sync
                      links across devices.
                    </p>
                  </div>
                </div>
                <button
                  onClick={signInWithGoogle}
                  className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-dark-card border border-gray-200 dark:border-dark-border rounded-lg hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-colors text-sm font-medium text-gray-700 dark:text-gray-300"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Sign in with Google
                </button>
              </div>
            </motion.div>
          )}

          {/* Dashboard link for logged-in users */}
          {user && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="mt-6 p-4 bg-gradient-to-r from-violet-50 to-purple-50 dark:from-violet-900/20 dark:to-purple-900/20 border border-violet-200 dark:border-violet-800/30 rounded-xl"
            >
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white dark:bg-dark-card rounded-lg shadow-sm">
                    <ChartBarIcon className="w-6 h-6 text-violet-600 dark:text-violet-400" />
                  </div>
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">
                      Links saved to your account
                    </p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                      View click analytics, visitor locations, and manage all
                      your links.
                    </p>
                  </div>
                </div>
                <Link
                  href="/dashboard"
                  className="flex items-center gap-2 px-4 py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 transition-colors text-sm font-medium"
                >
                  Go to Dashboard
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </Link>
              </div>
            </motion.div>
          )}

          {/* History Section */}
          {history.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="mt-8"
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                  <ClockIcon className="w-5 h-5 text-gray-500" aria-hidden="true" />
                  {t("tools.urlShortener.recentLinks")}
                </h2>
                <button
                  onClick={() => setShowClearHistoryConfirm(true)}
                  className="text-sm min-h-[44px] px-2 text-gray-500 hover:text-red-500 dark:text-gray-400 dark:hover:text-red-400 transition-colors"
                >
                  {t("tools.urlShortener.clearHistory")}
                </button>
              </div>

              <div className="space-y-3">
                <AnimatePresence>
                  {history.map((item) => (
                    <HistoryItemCard
                      key={item.id}
                      item={item}
                      onCopy={handleCopy}
                      onDelete={(id) => setPendingDeleteId(id)}
                      onGenerateQr={handleGenerateQr}
                      onViewAnalytics={handleViewAnalytics}
                      t={t}
                    />
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          )}

          {/* Features Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mt-12"
          >
            <h2
              className={`text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-4 ${spaceGrotesk.className}`}
            >
              {t("tools.urlShortener.whyUseTitle")}
            </h2>
            <p className="text-gray-600 dark:text-gray-300 mb-6">
              {t("tools.urlShortener.whyUseDescription")}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  icon: "🔗",
                  titleKey: "tools.urlShortener.featureFreeTitle",
                  descKey: "tools.urlShortener.featureFreeDesc",
                },
                {
                  icon: "⚡",
                  titleKey: "tools.urlShortener.featureFastTitle",
                  descKey: "tools.urlShortener.featureFastDesc",
                },
                {
                  icon: "📱",
                  titleKey: "tools.urlShortener.featureQrTitle",
                  descKey: "tools.urlShortener.featureQrDesc",
                },
                {
                  icon: "📋",
                  titleKey: "tools.urlShortener.featureHistoryTitle",
                  descKey: "tools.urlShortener.featureHistoryDesc",
                },
                {
                  icon: "🔒",
                  titleKey: "tools.urlShortener.featureSecureTitle",
                  descKey: "tools.urlShortener.featureSecureDesc",
                },
                {
                  icon: "🌐",
                  titleKey: "tools.urlShortener.featureShareTitle",
                  descKey: "tools.urlShortener.featureShareDesc",
                },
              ].map((feature, index) => (
                <div
                  key={index}
                  className="p-4 bg-white dark:bg-dark-card rounded-xl border border-gray-100 dark:border-dark-border"
                >
                  <div className="text-2xl mb-2" aria-hidden="true">
                    {feature.icon}
                  </div>
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                    {t(feature.titleKey)}
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {t(feature.descKey)}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Use Cases Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="mt-12"
          >
            <h2
              className={`text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-4 ${spaceGrotesk.className}`}
            >
              {t("tools.urlShortener.useCasesTitle")}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  titleKey: "tools.urlShortener.useCaseSocialTitle",
                  descKey: "tools.urlShortener.useCaseSocialDesc",
                },
                {
                  titleKey: "tools.urlShortener.useCaseMarketingTitle",
                  descKey: "tools.urlShortener.useCaseMarketingDesc",
                },
                {
                  titleKey: "tools.urlShortener.useCasePrintTitle",
                  descKey: "tools.urlShortener.useCasePrintDesc",
                },
                {
                  titleKey: "tools.urlShortener.useCaseMessagingTitle",
                  descKey: "tools.urlShortener.useCaseMessagingDesc",
                },
              ].map((useCase, index) => (
                <div
                  key={index}
                  className="p-4 bg-gradient-to-br from-gray-50 to-white dark:from-dark-card/50 dark:to-dark-card rounded-xl border border-gray-100 dark:border-dark-border"
                >
                  <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                    {t(useCase.titleKey)}
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    {t(useCase.descKey)}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* FAQ Section */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="mt-12 sm:mt-16"
          >
            <h2
              className={`text-xl sm:text-2xl font-bold text-gray-900 dark:text-white mb-6 text-center ${spaceGrotesk.className}`}
            >
              Frequently Asked Questions
            </h2>
            <div className="space-y-3 max-w-3xl mx-auto">
              {[
                {
                  q: "Is this URL shortener completely free?",
                  a: "Yes, our URL shortener is 100% free with no hidden costs or premium tiers. Shorten unlimited URLs without signing up or providing any personal information.",
                },
                {
                  q: "Do shortened URLs expire?",
                  a: "Shortened URLs created through our service are permanent and do not expire. They will continue to redirect to the original URL as long as the shortening service remains operational.",
                },
                {
                  q: "Can I track clicks on my shortened URLs?",
                  a: "Yes! Every link includes built-in analytics. Click the Stats button next to any link to see total clicks, unique visitors, and QR-scan vs direct-click breakdowns. Sign in with Google for detailed analytics including geographic location, devices, browsers, traffic sources, and UTM campaign tracking.",
                },
                {
                  q: "Is it safe to click on shortened URLs?",
                  a: "While our tool creates safe redirects, always be cautious with shortened links from unknown sources. Only shorten URLs you trust.",
                },
                {
                  q: "Can I generate a QR code for my short URL?",
                  a: "Yes! Every shortened URL includes a QR code option. Click the QR code icon next to your short link to generate and download a QR code instantly.",
                },
                {
                  q: "Why should I shorten URLs?",
                  a: "Short URLs are easier to share, look cleaner in posts, are easier to type from print materials, and don't break in emails or SMS. They're especially useful for social media with character limits.",
                },
                {
                  q: "Is there a limit to how many URLs I can shorten?",
                  a: "There's no limit. Shorten as many URLs as you need. Your recent links are saved locally in your browser for easy access.",
                },
                {
                  q: "Can I customize my short URL?",
                  a: "Our tool uses trusted shortening services that generate random short codes. For custom branded short links, you would need a dedicated URL shortening service with custom domain support.",
                },
              ].map((faq, index) => (
                <details
                  key={index}
                  className="group bg-white dark:bg-dark-card rounded-xl border border-gray-200 dark:border-dark-border overflow-hidden"
                >
                  <summary className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-dark-border/50 transition-colors">
                    <span className="font-medium text-gray-900 dark:text-white pr-4">
                      {faq.q}
                    </span>
                    <svg
                      className="w-5 h-5 text-gray-500 transform group-open:rotate-180 transition-transform flex-shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </summary>
                  <div className="px-4 pb-4 text-gray-600 dark:text-gray-300">
                    {faq.a}
                  </div>
                </details>
              ))}
            </div>
          </motion.section>

          {/* Related Tools */}
          <RelatedTools
            currentToolId="url-shortener"
            containerClassName="max-w-3xl"
          />
        </div>
      </main>

      <Footer />

      {/* Analytics Modal */}
      {showAnalytics && (
        <AnalyticsModal
          item={showAnalytics}
          onClose={() => setShowAnalytics(null)}
        />
      )}

      {/* Confirm: clear all history */}
      <ConfirmDialog
        isOpen={showClearHistoryConfirm}
        onClose={() => setShowClearHistoryConfirm(false)}
        onConfirm={handleClearHistory}
        title="Clear all links?"
        message={
          user
            ? "This permanently deletes all your saved links and their analytics from your account. This cannot be undone."
            : "This permanently deletes all your saved links and their locally stored analytics. This cannot be undone."
        }
        confirmLabel="Delete all"
      />

      {/* Confirm: delete single link */}
      <ConfirmDialog
        isOpen={pendingDeleteId !== null}
        onClose={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (pendingDeleteId) handleDeleteHistoryItem(pendingDeleteId);
        }}
        title="Delete this link?"
        message="This permanently deletes the short link and its analytics. Anyone using the link will no longer be redirected. This cannot be undone."
        confirmLabel="Delete"
      />
    </div>
  );
}
