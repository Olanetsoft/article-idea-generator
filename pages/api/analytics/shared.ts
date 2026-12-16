import { NextApiRequest, NextApiResponse } from "next";
import {
  createApiClient,
  createServiceRoleClient,
  isServiceRoleConfigured,
} from "@/lib/supabase/server";
import { getClientIP } from "@/lib/url-utils";
import {
  checkRateLimit,
  getRateLimitHeaders,
  RateLimits,
} from "@/lib/rate-limit";

interface ClickEvent {
  timestamp: string;
  country: string | null;
  country_name: string | null;
  city: string | null;
  device_type: string | null;
  browser: string | null;
  os: string | null;
  referrer_domain: string | null;
  source_type: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  fingerprint: string | null;
  ip_hash: string | null;
}

interface ShareTokenRow {
  token: string;
  expires_at: string | null;
  is_active: boolean;
  short_url_id: string;
}

interface ShortUrlSummaryRow {
  id: string;
  code: string;
  original_url: string;
  title: string | null;
  created_at: string;
  total_clicks: number;
  unique_clicks: number;
}

// Prototype-safe grouping helper
function groupAndCount<T>(
  items: T[],
  keyFn: (item: T) => string | null | undefined,
): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();

  items.forEach((item) => {
    const key = keyFn(item) || "Unknown";
    counts.set(key, (counts.get(key) || 0) + 1);
  });

  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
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

  const { token, period = "30d" } = req.query;

  if (typeof token !== "string" || !token.trim()) {
    return res.status(400).json({ error: "Invalid token" });
  }

  // Use service role client server-side because RLS restricts analytics_share_tokens
  // and click_events SELECT to the URL owner. Access is strictly scoped to the single
  // validated active, unexpired share token.
  const supabase = isServiceRoleConfigured()
    ? createServiceRoleClient()
    : createApiClient(req, res);

  // Verify the share token
  const { data: shareToken, error: tokenError } = await supabase
    .from("analytics_share_tokens")
    .select("token, expires_at, is_active, short_url_id")
    .eq("token", token.trim())
    .eq("is_active", true)
    .single<ShareTokenRow>();

  if (tokenError || !shareToken) {
    return res.status(404).json({ error: "Invalid or expired share token" });
  }

  if (shareToken.expires_at && new Date(shareToken.expires_at) < new Date()) {
    return res.status(410).json({ error: "This share link has expired" });
  }

  // Get the short URL data
  const { data: shortUrl, error: urlError } = await supabase
    .from("short_urls")
    .select(
      "id, code, original_url, title, created_at, total_clicks, unique_clicks",
    )
    .eq("id", shareToken.short_url_id)
    .single<ShortUrlSummaryRow>();

  if (urlError || !shortUrl) {
    return res.status(404).json({ error: "URL not found" });
  }

  // Calculate date range
  const now = new Date();
  let startDate: Date;

  switch (period) {
    case "24h":
      startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case "7d":
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case "30d":
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case "all":
    default:
      startDate = new Date(0);
  }

  // Fetch click events scoped strictly to this short_url_id
  let query = supabase
    .from("click_events")
    .select("*")
    .eq("short_url_id", shortUrl.id)
    .order("timestamp", { ascending: false });

  if (period !== "all") {
    query = query.gte("timestamp", startDate.toISOString());
  }

  const { data: clickEvents, error: clickError } = await query
    .limit(10000)
    .returns<ClickEvent[]>();

  if (clickError) {
    console.error("Error fetching clicks:", clickError);
    return res.status(500).json({ error: "Failed to fetch analytics" });
  }

  const events = clickEvents || [];

  const countries = groupAndCount(events, (c) => c.country_name || c.country);
  const devices = groupAndCount(events, (c) => c.device_type);
  const browsers = groupAndCount(events, (c) => c.browser);
  const sources = groupAndCount(events, (c) => c.source_type);
  const referrers = groupAndCount(events, (c) => c.referrer_domain);
  const utmSources = groupAndCount(
    events.filter((c) => c.utm_source),
    (c) => c.utm_source,
  );
  const utmMediums = groupAndCount(
    events.filter((c) => c.utm_medium),
    (c) => c.utm_medium,
  );
  const utmCampaigns = groupAndCount(
    events.filter((c) => c.utm_campaign),
    (c) => c.utm_campaign,
  );

  // Timeline (daily aggregation)
  const timelineMap = new Map<string, number>();
  events.forEach((c) => {
    const date = c.timestamp.split("T")[0];
    timelineMap.set(date, (timelineMap.get(date) || 0) + 1);
  });
  const timeline = Array.from(timelineMap.entries())
    .map(([date, clicks]) => ({ date, clicks }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Hourly distribution (0-23 UTC)
  const hourlyClicks = new Array<number>(24).fill(0);
  events.forEach((c) => {
    const hour = new Date(c.timestamp).getUTCHours();
    if (hour >= 0 && hour < 24) {
      hourlyClicks[hour] += 1;
    }
  });
  const hourlyDistribution = hourlyClicks.map((clicks, hour) => ({
    hour,
    clicks,
  }));

  const qrScans = events.filter((c) => c.source_type === "qr").length;
  const periodTotalClicks = events.length;
  const periodUniqueClicks = new Set(
    events.map((e) => e.fingerprint || e.ip_hash),
  ).size;

  return res.status(200).json({
    code: shortUrl.code,
    originalUrl: shortUrl.original_url,
    title: shortUrl.title,
    createdAt: shortUrl.created_at,
    totalClicks: periodTotalClicks,
    uniqueClicks: periodUniqueClicks,
    qrScans,
    countries,
    devices,
    browsers,
    sources,
    referrers,
    timeline,
    utmSources,
    utmMediums,
    utmCampaigns,
    hourlyDistribution,
  });
}
