import type { NextApiRequest, NextApiResponse } from "next";
import { createApiClient } from "@/lib/supabase/server";
import { getClientIP } from "@/lib/url-utils";
import {
  checkRateLimit,
  getRateLimitHeaders,
  RateLimits,
} from "@/lib/rate-limit";

// Prototype-safe helper to group and count items
function groupAndCount<T>(
  items: T[],
  keyFn: (item: T) => string | null,
  defaultKey = "Unknown",
): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  items.forEach((item) => {
    const key = keyFn(item) || defaultKey;
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

interface ShortUrlData {
  id: string;
  user_id: string | null;
  code: string;
  original_url: string;
  title: string | null;
  created_at: string;
  total_clicks: number;
  unique_clicks: number;
}

interface ClickEvent {
  id: string;
  short_url_id: string;
  timestamp: string;
  fingerprint: string | null;
  ip_hash: string | null;
  user_agent: string | null;
  referrer: string | null;
  referrer_domain: string | null;
  country: string | null;
  city: string | null;
  device_type: string | null;
  browser: string | null;
  os: string | null;
  source_type: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
}

function singleQueryParam(
  value: string | string[] | undefined,
): string | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Rate limiting - 30 requests per minute per IP
  const ip = getClientIP(
    req.headers as Record<string, string | string[] | undefined>,
    req.socket.remoteAddress,
  );
  const rateLimit = checkRateLimit(ip, RateLimits.analytics);

  const rateLimitHeaders = getRateLimitHeaders(rateLimit);
  Object.entries(rateLimitHeaders).forEach(([key, value]) => {
    res.setHeader(key, value);
  });

  if (!rateLimit.success) {
    return res.status(429).json({
      error: "Too many requests. Please try again later.",
      retryAfter: Math.ceil((rateLimit.resetTime - Date.now()) / 1000),
    });
  }

  const supabase = createApiClient(req, res);
  const code = singleQueryParam(req.query.code);
  const period = singleQueryParam(req.query.period) || "30d";

  if (!code) {
    return res.status(400).json({ error: "URL code is required" });
  }

  // Authenticate FIRST so unauthenticated callers cannot enumerate short codes
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return res.status(401).json({
      error: "Sign in to view analytics for your links",
    });
  }

  // Get the short URL and verify ownership
  const { data: shortUrl, error: urlError } = await supabase
    .from("short_urls")
    .select(
      "id, user_id, code, original_url, title, created_at, total_clicks, unique_clicks",
    )
    .eq("code", code)
    .eq("user_id", user.id)
    .single<ShortUrlData>();

  if (urlError || !shortUrl) {
    return res.status(404).json({ error: "Short URL not found" });
  }

  // Calculate date range based on period parameter
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let startDate: Date;
  let endDate: Date | null = null;
  let previousPeriodStart: Date;
  let previousPeriodEnd: Date;

  const customStart = singleQueryParam(req.query.startDate);
  const customEnd = singleQueryParam(req.query.endDate);

  switch (period) {
    case "7d":
      startDate = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      previousPeriodEnd = startDate;
      previousPeriodStart = new Date(
        today.getTime() - 14 * 24 * 60 * 60 * 1000,
      );
      break;
    case "30d":
      startDate = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      previousPeriodEnd = startDate;
      previousPeriodStart = new Date(
        today.getTime() - 60 * 24 * 60 * 60 * 1000,
      );
      break;
    case "90d":
      startDate = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
      previousPeriodEnd = startDate;
      previousPeriodStart = new Date(
        today.getTime() - 180 * 24 * 60 * 60 * 1000,
      );
      break;
    case "custom":
      if (customStart && customEnd) {
        const parsedStart = new Date(customStart);
        const parsedEnd = new Date(customEnd);
        if (
          Number.isNaN(parsedStart.getTime()) ||
          Number.isNaN(parsedEnd.getTime())
        ) {
          return res.status(400).json({ error: "Invalid custom date range" });
        }
        // Include the entire end day when a YYYY-MM-DD date string is supplied
        if (/^\d{4}-\d{2}-\d{2}$/.test(customEnd)) {
          parsedEnd.setUTCHours(23, 59, 59, 999);
        }
        if (parsedEnd.getTime() < parsedStart.getTime()) {
          return res
            .status(400)
            .json({ error: "End date must be on or after start date" });
        }
        startDate = parsedStart;
        endDate = parsedEnd;
        const periodLength = Math.max(
          24 * 60 * 60 * 1000,
          parsedEnd.getTime() - parsedStart.getTime(),
        );
        previousPeriodEnd = startDate;
        previousPeriodStart = new Date(startDate.getTime() - periodLength);
      } else {
        startDate = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
        previousPeriodEnd = startDate;
        previousPeriodStart = new Date(
          today.getTime() - 60 * 24 * 60 * 60 * 1000,
        );
      }
      break;
    case "all":
    default:
      startDate = new Date(0);
      previousPeriodEnd = new Date(0);
      previousPeriodStart = new Date(0);
  }

  // Get click events with cap to prevent memory issues
  const MAX_EVENTS = 10000;
  let clicksQuery = supabase
    .from("click_events")
    .select("*")
    .eq("short_url_id", shortUrl.id)
    .gte("timestamp", startDate.toISOString());

  if (endDate) {
    clicksQuery = clicksQuery.lte("timestamp", endDate.toISOString());
  }

  const { data: clicks, error: clicksError } = await clicksQuery
    .order("timestamp", { ascending: false })
    .limit(MAX_EVENTS)
    .returns<ClickEvent[]>();

  if (clicksError) {
    console.error("Error fetching clicks:", clicksError);
    return res.status(500).json({
      error: "Error fetching click analytics",
    });
  }

  const clickEvents: ClickEvent[] = clicks || [];

  const topCountries = groupAndCount(clickEvents, (c) => c.country).slice(
    0,
    10,
  );
  const deviceBreakdown = groupAndCount(
    clickEvents,
    (c) => c.device_type,
    "unknown",
  );
  const browserBreakdown = groupAndCount(clickEvents, (c) => c.browser);
  const sourceBreakdown = groupAndCount(
    clickEvents,
    (c) => c.source_type,
    "direct",
  );
  const topReferrers = groupAndCount(
    clickEvents,
    (c) => c.referrer_domain,
    "Direct",
  ).slice(0, 10);

  // Clicks by day
  const clicksByDay = new Map<string, number>();
  clickEvents.forEach((c) => {
    const day = new Date(c.timestamp).toISOString().split("T")[0];
    clicksByDay.set(day, (clicksByDay.get(day) || 0) + 1);
  });
  const timeline = Array.from(clicksByDay.entries())
    .map(([date, count]) => ({ date, clicks: count }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const recentClicks = clickEvents.slice(0, 20).map((c) => ({
    timestamp: c.timestamp,
    country: c.country,
    city: c.city,
    deviceType: c.device_type,
    browser: c.browser,
    os: c.os,
    referrer: c.referrer_domain,
    sourceType: c.source_type,
    utmSource: c.utm_source,
    utmMedium: c.utm_medium,
    utmCampaign: c.utm_campaign,
  }));

  const qrScans = clickEvents.filter((c) => c.source_type === "qr").length;

  const utmSources = groupAndCount(
    clickEvents.filter((c) => c.utm_source),
    (c) => c.utm_source,
  );
  const utmMediums = groupAndCount(
    clickEvents.filter((c) => c.utm_medium),
    (c) => c.utm_medium,
  );
  const utmCampaigns = groupAndCount(
    clickEvents.filter((c) => c.utm_campaign),
    (c) => c.utm_campaign,
  );

  // Hourly distribution (0-23 UTC)
  const hourlyClicks = new Array<number>(24).fill(0);
  clickEvents.forEach((c) => {
    const hour = new Date(c.timestamp).getUTCHours();
    if (hour >= 0 && hour < 24) {
      hourlyClicks[hour] += 1;
    }
  });
  const hourlyDistribution = hourlyClicks.map((count, hour) => ({
    hour,
    clicks: count,
  }));

  // Calculate trend (compare with previous period)
  let clicksTrend: number | undefined;
  let previousPeriodClicks: number | undefined;

  if (period !== "all" && previousPeriodStart.getTime() > 0) {
    const { count: prevCount } = await supabase
      .from("click_events")
      .select("*", { count: "exact", head: true })
      .eq("short_url_id", shortUrl.id)
      .gte("timestamp", previousPeriodStart.toISOString())
      .lt("timestamp", previousPeriodEnd.toISOString());

    previousPeriodClicks = prevCount || 0;

    if (previousPeriodClicks > 0) {
      clicksTrend =
        ((clickEvents.length - previousPeriodClicks) / previousPeriodClicks) *
        100;
    } else if (clickEvents.length > 0) {
      clicksTrend = 100;
    }
  }

  // Keep totalClicks/uniqueClicks consistent with the selected period
  const totalClicks =
    period === "all"
      ? Math.max(shortUrl.total_clicks, clickEvents.length)
      : clickEvents.length;
  const uniqueClicks =
    period === "all"
      ? shortUrl.unique_clicks
      : new Set(clickEvents.map((e) => e.fingerprint || e.ip_hash || e.id))
          .size;

  return res.status(200).json({
    code: shortUrl.code,
    originalUrl: shortUrl.original_url,
    title: shortUrl.title,
    createdAt: shortUrl.created_at,
    totalClicks,
    uniqueClicks,
    qrScans,
    previousPeriodClicks,
    clicksTrend,
    countries: topCountries,
    devices: deviceBreakdown,
    browsers: browserBreakdown,
    sources: sourceBreakdown,
    referrers: topReferrers,
    timeline,
    utmSources,
    utmMediums,
    utmCampaigns,
    hourlyDistribution,
    recentClicks,
  });
}
