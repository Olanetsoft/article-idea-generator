import { GetServerSideProps, GetServerSidePropsContext } from "next";
import { useEffect, useRef, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import {
  getLocalShortUrls,
  saveLocalClickEvent,
  parseReferrer,
  detectDeviceType,
  detectBrowser,
  detectOS,
  generateFingerprint,
  parseUtmParams,
} from "@/lib/analytics";
import { createServerClient } from "@/lib/supabase/server";
import type { ClickEvent } from "@/types/analytics";

interface UrlData {
  code: string;
  originalUrl: string;
  title?: string;
  source: "supabase" | "localStorage";
}

interface RedirectPageProps {
  code: string;
  // URL data from Supabase (if found and active/unexpired)
  supabaseUrl: {
    originalUrl: string;
    title: string | null;
  } | null;
  // Analytics data captured server-side (IP is already hashed server-side for privacy)
  clickData: {
    ipHash: string;
    userAgent: string;
    referrer: string | null;
    country: string | null;
    city: string | null;
    timestamp: string;
  };
}

export default function RedirectPage({
  code,
  supabaseUrl,
  clickData,
}: RedirectPageProps) {
  const [urlData, setUrlData] = useState<UrlData | null>(null);
  const [notFound, setNotFound] = useState(false);
  const hasRedirectedRef = useRef(false);

  useEffect(() => {
    // First check if we have Supabase data
    if (supabaseUrl) {
      setUrlData({
        code,
        originalUrl: supabaseUrl.originalUrl,
        title: supabaseUrl.title || undefined,
        source: "supabase",
      });
      return;
    }

    // Fall back to local storage
    const urls = getLocalShortUrls();
    const found = urls.find((u) => u.code === code);

    if (found) {
      setUrlData({
        code: found.code,
        originalUrl: found.originalUrl,
        title: found.title,
        source: "localStorage",
      });
    } else {
      setNotFound(true);
    }
  }, [code, supabaseUrl]);

  useEffect(() => {
    if (!urlData || hasRedirectedRef.current) return;
    hasRedirectedRef.current = true;

    const urlParams = new URLSearchParams(window.location.search);
    const sourceType = urlParams.get("source") === "qr" ? "qr" : "direct";
    const utmParams = parseUtmParams(window.location.href);

    const trackAndRedirect = async () => {
      try {
        // Compute privacy-preserving fingerprint, falling back safely if crypto.subtle
        // is unavailable (e.g. non-HTTPS contexts or restricted WebViews)
        let fingerprint = clickData.ipHash || "anon";
        try {
          fingerprint = await generateFingerprint(
            clickData.userAgent,
            clickData.ipHash,
            typeof navigator !== "undefined" ? navigator.language : "",
          );
        } catch {
          // Keep server-computed ipHash fallback
        }

        if (urlData.source === "supabase") {
          await fetch("/api/urls/track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code,
              sourceType,
              fingerprint,
              referrer: clickData.referrer,
              utmSource: utmParams.utm_source,
              utmMedium: utmParams.utm_medium,
              utmCampaign: utmParams.utm_campaign,
            }),
          });
        } else {
          const event: ClickEvent = {
            id: `${code}-${Date.now()}`,
            shortUrlId: code,
            timestamp: clickData.timestamp,
            userAgent: clickData.userAgent,
            referrer: parseReferrer(clickData.referrer),
            country: clickData.country ?? undefined,
            city: clickData.city ?? undefined,
            deviceType: detectDeviceType(clickData.userAgent),
            browser: detectBrowser(clickData.userAgent),
            os: detectOS(clickData.userAgent),
            fingerprint,
            sourceType,
            utmSource: utmParams.utm_source,
            utmMedium: utmParams.utm_medium,
            utmCampaign: utmParams.utm_campaign,
          };

          saveLocalClickEvent(code, event);
        }
      } catch (error) {
        console.error("Failed to track click:", error);
      } finally {
        // Always redirect regardless of analytics/crypto errors
        try {
          const targetUrl = new URL(urlData.originalUrl);
          if (
            targetUrl.protocol === "http:" ||
            targetUrl.protocol === "https:"
          ) {
            window.location.replace(urlData.originalUrl);
          } else {
            console.error("Invalid URL protocol:", targetUrl.protocol);
            window.location.replace("/");
          }
        } catch {
          window.location.replace("/");
        }
      }
    };

    trackAndRedirect();
  }, [urlData, code, clickData]);

  // Show 404 page for invalid or expired codes
  if (notFound) {
    return (
      <>
        <Head>
          <title>Link Not Found | Article Idea Generator</title>
          <meta name="robots" content="noindex, nofollow" />
        </Head>
        <main
          id="main-content"
          className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-black"
        >
          <div className="text-center p-8 max-w-md">
            <div
              className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-100 dark:bg-red-500/20 flex items-center justify-center"
              aria-hidden="true"
            >
              <svg
                className="w-10 h-10 text-red-600 dark:text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                />
              </svg>
            </div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-3">
              Link Not Found
            </h1>
            <p className="text-gray-500 dark:text-gray-400 mb-6">
              The shortened link{" "}
              <code className="text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-zinc-800 px-2 py-1 rounded">
                aigl.ink/r/{code}
              </code>{" "}
              doesn&apos;t exist or has expired.
            </p>
            <Link
              href="/tools/url-shortener"
              className="inline-flex items-center gap-2 px-6 py-3 bg-violet-600 text-white font-semibold rounded-lg hover:bg-violet-700 transition-colors duration-200 shadow-sm"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                />
              </svg>
              Create a Short Link
            </Link>
          </div>
        </main>
      </>
    );
  }

  // Show loading state while looking up or redirecting
  return (
    <>
      <Head>
        <title>
          {urlData?.title
            ? `Redirecting to ${urlData.title}`
            : "Redirecting…"}{" "}
          | aigl.ink
        </title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>
      <main
        id="main-content"
        className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-50 via-white to-gray-100 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-800"
      >
        <div className="text-center p-8" role="status" aria-live="polite">
          <div className="relative w-16 h-16 mx-auto mb-6" aria-hidden="true">
            <div className="absolute inset-0 rounded-full border-4 border-gray-200 dark:border-zinc-700" />
            <div className="absolute inset-0 rounded-full border-4 border-violet-500 border-t-transparent animate-spin" />
          </div>
          <h1 className="text-2xl font-semibold text-gray-900 dark:text-white mb-2">
            Redirecting…
          </h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            You&apos;re being redirected to your destination
          </p>
          {urlData?.originalUrl && (
            <p className="text-gray-400 dark:text-gray-500 text-xs mt-4 max-w-sm truncate">
              {urlData.originalUrl}
            </p>
          )}
        </div>
      </main>
    </>
  );
}

export const getServerSideProps: GetServerSideProps<RedirectPageProps> = async (
  context: GetServerSidePropsContext,
) => {
  const { code } = context.params as { code: string };

  // Hash client IP strictly server-side so raw IPs are never embedded in __NEXT_DATA__
  const { createHash, createHmac } = await import("crypto");
  const realIp = context.req.headers["x-real-ip"];
  const forwarded = context.req.headers["x-forwarded-for"];
  const rawIp =
    (typeof realIp === "string" ? realIp.trim() : "") ||
    (Array.isArray(forwarded)
      ? forwarded[0]
      : forwarded?.split(",")[0]?.trim()) ||
    context.req.socket?.remoteAddress ||
    "unknown";

  const secret = process.env.IP_HASH_SECRET;
  const ipHash = secret
    ? createHmac("sha256", secret).update(rawIp).digest("hex").substring(0, 16)
    : createHash("sha256").update(rawIp).digest("hex").substring(0, 16);

  const userAgent = context.req.headers["user-agent"] || "unknown";
  const referrer = context.req.headers.referer || null;

  const isVercel = process.env.VERCEL === "1";
  const country = isVercel
    ? (context.req.headers["x-vercel-ip-country"] as string) || null
    : null;
  const city = isVercel
    ? (context.req.headers["x-vercel-ip-city"] as string) || null
    : null;

  const clickData = {
    ipHash,
    userAgent,
    referrer,
    country,
    city,
    timestamp: new Date().toISOString(),
  };

  // Try to find the active, unexpired URL in Supabase first
  let supabaseUrl: RedirectPageProps["supabaseUrl"] = null;

  try {
    const supabase = createServerClient(context.req, context.res);
    const { data } = await supabase
      .from("short_urls")
      .select("original_url, title, is_active, expires_at")
      .eq("code", code)
      .eq("is_active", true)
      .single<{
        original_url: string;
        title: string | null;
        is_active: boolean;
        expires_at: string | null;
      }>();

    if (
      data &&
      data.is_active &&
      (!data.expires_at || new Date(data.expires_at) > new Date())
    ) {
      supabaseUrl = {
        originalUrl: data.original_url,
        title: data.title,
      };
    }
  } catch (error) {
    // Supabase not configured or error - will fall back to localStorage
    console.error("Supabase lookup error:", error);
  }

  return {
    props: {
      code,
      supabaseUrl,
      clickData,
    },
  };
};
