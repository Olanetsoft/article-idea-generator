import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { DashboardLayout } from "@/components";
import { useAuth } from "@/contexts";
import { useSavedWorkspace } from "@/hooks/useSavedWorkspace";

interface DashboardStats {
  totalLinks: number;
  totalClicks: number;
  uniqueClicks: number;
  topLink: {
    code: string;
    originalUrl: string;
    title: string | null;
    clickCount: number;
  } | null;
  recentLinks: Array<{
    id: string;
    code: string;
    originalUrl: string;
    title: string | null;
    clickCount: number;
    createdAt: string;
  }>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { titles, abstracts, coverPresets, totalCount } = useSavedWorkspace();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/urls");
      if (!response.ok) throw new Error("Failed to fetch links");

      const { urls } = await response.json();

      // Calculate stats using camelCase properties from API response
      const totalLinks = urls.length;
      const totalClicks = urls.reduce(
        (acc: number, url: any) => acc + (url.totalClicks || 0),
        0,
      );
      const uniqueClicks = urls.reduce(
        (acc: number, url: any) => acc + (url.uniqueClicks || 0),
        0,
      );

      // Find top link
      const sortedByClicks = [...urls].sort(
        (a: any, b: any) => (b.totalClicks || 0) - (a.totalClicks || 0),
      );
      const topLink = sortedByClicks[0]
        ? {
            code: sortedByClicks[0].code,
            originalUrl: sortedByClicks[0].originalUrl,
            title: sortedByClicks[0].title,
            clickCount: sortedByClicks[0].totalClicks || 0,
          }
        : null;

      // Recent links
      const recentLinks = urls.slice(0, 5).map((url: any) => ({
        id: url.id,
        code: url.code,
        originalUrl: url.originalUrl,
        title: url.title,
        clickCount: url.totalClicks || 0,
        createdAt: url.createdAt,
      }));

      setStats({
        totalLinks,
        totalClicks,
        uniqueClicks,
        topLink,
        recentLinks,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchStats();
  }, [user, fetchStats]);

  return (
    <DashboardLayout
      title="Dashboard"
      description="Overview of your links and analytics"
    >
      {isLoading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          aria-busy="true"
          aria-label="Loading dashboard stats"
        >
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 animate-pulse"
              aria-hidden="true"
            >
              <div className="h-4 w-24 bg-gray-200 dark:bg-zinc-700 rounded mb-3" />
              <div className="h-8 w-16 bg-gray-200 dark:bg-zinc-700 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="p-5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400"
        >
          <p className="mb-3">{error}</p>
          <button
            onClick={fetchStats}
            className="px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            <StatsCard
              title="Total Links"
              value={stats?.totalLinks || 0}
              icon={
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                  />
                </svg>
              }
              color="violet"
            />
            <StatsCard
              title="Total Clicks"
              value={stats?.totalClicks || 0}
              icon={
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122"
                  />
                </svg>
              }
              color="violet"
            />
            <StatsCard
              title="Unique Clicks"
              value={stats?.uniqueClicks || 0}
              icon={
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"
                  />
                </svg>
              }
              color="violet"
            />
          </div>

          {/* Saved Workspace Quick Summary */}
          <Link
            href="/dashboard/saved"
            className="group mb-8 p-5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:border-violet-400 dark:hover:border-violet-500 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-base font-semibold text-gray-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors">
                  Saved Workspace
                </h2>
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400 tabular-nums">
                  {totalCount} saved
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
                <span>
                  {titles.length} {titles.length === 1 ? "title" : "titles"}
                </span>
                <span>
                  {abstracts.length}{" "}
                  {abstracts.length === 1 ? "abstract" : "abstracts"}
                </span>
                <span>
                  {coverPresets.length}{" "}
                  {coverPresets.length === 1 ? "cover preset" : "cover presets"}
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-600 dark:text-violet-400 shrink-0">
              Open workspace
              <svg
                className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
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
            </span>
          </Link>

          {/* Top Performing Link */}
          {stats?.topLink && (
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                Top Performing Link
              </h2>
              <div className="p-5 rounded-xl bg-violet-50 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/20">
                <div className="flex items-center justify-between flex-wrap gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-violet-600 dark:text-violet-400 font-mono text-base mb-1">
                      aigl.ink/r/{stats.topLink.code}
                    </p>
                    <p className="text-gray-500 dark:text-gray-400 truncate text-sm">
                      {stats.topLink.title || stats.topLink.originalUrl}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
                      {stats.topLink.clickCount.toLocaleString()}
                    </p>
                    <p className="text-gray-500 dark:text-gray-400 text-sm">
                      clicks
                    </p>
                  </div>
                </div>
                <Link
                  href={`/dashboard/analytics?code=${stats.topLink.code}`}
                  className="inline-flex items-center gap-2 mt-4 text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors text-sm font-medium"
                >
                  View Analytics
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
            </div>
          )}

          {/* Recent Links */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                Recent Links
              </h2>
              <Link
                href="/dashboard/links"
                className="text-violet-600 dark:text-violet-400 hover:text-violet-700 dark:hover:text-violet-300 transition-colors text-sm font-medium"
              >
                View All →
              </Link>
            </div>
            {stats?.recentLinks && stats.recentLinks.length > 0 ? (
              <div className="space-y-2.5">
                {stats.recentLinks.map((link) => (
                  <Link
                    key={link.id}
                    href={`/dashboard/analytics?code=${link.code}`}
                    aria-label={`View analytics for aigl.ink/r/${link.code}`}
                    className="group p-4 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 hover:border-violet-400 dark:hover:border-violet-500 transition-colors flex items-center justify-between gap-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-violet-600 dark:text-violet-400 font-mono text-sm">
                        aigl.ink/r/{link.code}
                      </p>
                      <p className="text-gray-600 dark:text-gray-400 text-sm truncate">
                        {link.title || link.originalUrl}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-gray-900 dark:text-white font-semibold tabular-nums">
                          {link.clickCount.toLocaleString()}
                        </p>
                        <p className="text-gray-500 dark:text-gray-400 text-xs">
                          clicks
                        </p>
                      </div>
                      <svg
                        className="w-4 h-4 text-gray-400 group-hover:text-violet-600 dark:group-hover:text-violet-400 transition-colors"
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
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="p-8 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 text-center">
                <p className="text-gray-500 dark:text-gray-400 mb-4">
                  You haven&apos;t created any links yet.
                </p>
                <Link
                  href="/tools/url-shortener"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-violet-600 text-white font-medium rounded-lg hover:bg-violet-700 transition-colors"
                >
                  Create Your First Link
                </Link>
              </div>
            )}
          </div>
        </>
      )}
    </DashboardLayout>
  );
}

function StatsCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  color: "violet" | "emerald";
}) {
  const colorClasses = {
    violet:
      "bg-violet-100 dark:bg-violet-500/20 text-violet-600 dark:text-violet-400",
    emerald:
      "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400",
  };

  return (
    <div className="p-5 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800">
      <div className="flex items-center justify-between mb-3">
        <span className="text-gray-500 dark:text-gray-400 text-sm">
          {title}
        </span>
        <div
          className={`p-2 rounded-lg ${colorClasses[color]}`}
          aria-hidden="true"
        >
          {icon}
        </div>
      </div>
      <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums">
        {value.toLocaleString()}
      </p>
    </div>
  );
}
