import type { NextApiRequest, NextApiResponse } from "next";
import { createApiClient } from "@/lib/supabase/server";
import { getClientIP } from "@/lib/url-utils";
import {
  checkRateLimit,
  getRateLimitHeaders,
  RateLimits,
} from "@/lib/rate-limit";

interface ClickEvent {
  id: string;
  short_url_id: string;
  timestamp: string;
  ip_hash: string | null;
  user_agent: string | null;
  referrer: string | null;
  referrer_domain: string | null;
  country: string | null;
  country_name: string | null;
  city: string | null;
  region: string | null;
  device_type: string | null;
  browser: string | null;
  browser_version: string | null;
  os: string | null;
  os_version: string | null;
  source_type: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
}

interface ShortUrlData {
  id: string;
  user_id: string | null;
  code: string;
  original_url: string;
  title: string | null;
}

function singleQueryParam(
  value: string | string[] | undefined,
): string | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

/**
 * CSV formula-injection and RFC 4180 quote escaping.
 * Always normalizes newlines, neutralizes formula triggers (including leading
 * whitespace/tab/CR), and escapes double quotes so attackers cannot break out
 * of a quoted CSV cell.
 */
export function escapeCsvValue(value: string): string {
  if (!value) return "";
  // Flatten embedded CR/LF so a single value cannot inject new rows
  let safe = value.replace(/\r\n|\r|\n/g, " ");
  // Neutralize spreadsheet formula triggers (even after leading whitespace/tabs)
  if (/^[\s\t]*[=+\-@]/.test(safe) || /^\t/.test(safe)) {
    safe = `'${safe}`;
  }
  // Always escape double quotes AFTER formula prefixing
  return safe.replace(/"/g, '""');
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Rate limiting - 5 exports per minute per IP
  const ip = getClientIP(
    req.headers as Record<string, string | string[] | undefined>,
    req.socket.remoteAddress,
  );
  const rateLimit = checkRateLimit(ip, RateLimits.export);

  const rateLimitHeaders = getRateLimitHeaders(rateLimit);
  Object.entries(rateLimitHeaders).forEach(([key, value]) => {
    res.setHeader(key, value);
  });

  if (!rateLimit.success) {
    return res.status(429).json({
      error: "Too many export requests. Please try again later.",
      retryAfter: Math.ceil((rateLimit.resetTime - Date.now()) / 1000),
    });
  }

  const supabase = createApiClient(req, res);
  const code = singleQueryParam(req.query.code);

  const ALLOWED_FORMATS = ["csv", "json"] as const;
  const ALLOWED_PERIODS = ["7d", "30d", "90d", "all", "custom"] as const;

  const rawFormat = singleQueryParam(req.query.format);
  const rawPeriod = singleQueryParam(req.query.period);

  const format: (typeof ALLOWED_FORMATS)[number] = ALLOWED_FORMATS.includes(
    rawFormat as (typeof ALLOWED_FORMATS)[number],
  )
    ? (rawFormat as (typeof ALLOWED_FORMATS)[number])
    : "csv";

  const period: (typeof ALLOWED_PERIODS)[number] = ALLOWED_PERIODS.includes(
    rawPeriod as (typeof ALLOWED_PERIODS)[number],
  )
    ? (rawPeriod as (typeof ALLOWED_PERIODS)[number])
    : "30d";

  if (!code) {
    return res.status(400).json({ error: "URL code is required" });
  }

  // Authenticate FIRST to prevent short-code enumeration
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // Sanitize code for use in filenames (preserve nanoid's _ and -)
  const safeCode = code.replace(/[^a-zA-Z0-9_-]/g, "") || "link";

  // Get the short URL and verify ownership
  const { data: shortUrl, error: urlError } = await supabase
    .from("short_urls")
    .select("id, user_id, code, original_url, title")
    .eq("code", code)
    .eq("user_id", user.id)
    .single<ShortUrlData>();

  if (urlError || !shortUrl) {
    return res.status(404).json({ error: "Short URL not found" });
  }

  // Calculate date range
  const now = new Date();
  let startDate: Date;
  let endDate: Date | null = null;

  switch (period) {
    case "7d":
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case "30d":
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case "90d":
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      break;
    case "custom": {
      const customStart = singleQueryParam(req.query.startDate);
      const customEnd = singleQueryParam(req.query.endDate);
      if (customStart && customEnd) {
        const parsedStart = new Date(customStart);
        const parsedEnd = new Date(customEnd);
        if (
          Number.isNaN(parsedStart.getTime()) ||
          Number.isNaN(parsedEnd.getTime())
        ) {
          return res.status(400).json({ error: "Invalid custom date range" });
        }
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
      } else {
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      }
      break;
    }
    case "all":
      startDate = new Date(0);
      break;
  }

  // Get click events with explicit upper bound to prevent memory exhaustion
  const MAX_EXPORT_ROWS = 10000;
  let query = supabase
    .from("click_events")
    .select("*")
    .eq("short_url_id", shortUrl.id)
    .gte("timestamp", startDate.toISOString());

  if (endDate) {
    query = query.lte("timestamp", endDate.toISOString());
  }

  const { data: clicks, error: clicksError } = await query
    .order("timestamp", { ascending: false })
    .limit(MAX_EXPORT_ROWS)
    .returns<ClickEvent[]>();

  if (clicksError) {
    console.error("Error fetching clicks:", clicksError);
    return res.status(500).json({ error: "Failed to fetch analytics" });
  }

  const clickEvents = clicks || [];

  const exportData = clickEvents.map((click) => ({
    timestamp: click.timestamp,
    country_code: click.country || "",
    country: click.country_name || click.country || "Unknown",
    region: click.region || "",
    city: click.city || "Unknown",
    device: click.device_type || "Unknown",
    browser: click.browser || "Unknown",
    browser_version: click.browser_version || "",
    os: click.os || "Unknown",
    os_version: click.os_version || "",
    referrer: click.referrer_domain || "Direct",
    full_referrer: click.referrer || "",
    source: click.source_type || "direct",
    utm_source: click.utm_source || "",
    utm_medium: click.utm_medium || "",
    utm_campaign: click.utm_campaign || "",
  }));

  if (format === "json") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="analytics-${safeCode}-${period}.json"`,
    );
    return res.status(200).json({
      shortUrl: {
        code: shortUrl.code,
        originalUrl: shortUrl.original_url,
        title: shortUrl.title,
      },
      period,
      exportedAt: new Date().toISOString(),
      totalClicks: exportData.length,
      clicks: exportData,
    });
  }

  const headers = [
    "Timestamp",
    "Country Code",
    "Country",
    "Region",
    "City",
    "Device",
    "Browser",
    "Browser Version",
    "OS",
    "OS Version",
    "Referrer",
    "Full Referrer URL",
    "Source",
    "UTM Source",
    "UTM Medium",
    "UTM Campaign",
  ];

  const csvRows = [
    headers.join(","),
    ...exportData.map((row) =>
      [
        `"${escapeCsvValue(row.timestamp)}"`,
        `"${escapeCsvValue(row.country_code)}"`,
        `"${escapeCsvValue(row.country)}"`,
        `"${escapeCsvValue(row.region)}"`,
        `"${escapeCsvValue(row.city)}"`,
        `"${escapeCsvValue(row.device)}"`,
        `"${escapeCsvValue(row.browser)}"`,
        `"${escapeCsvValue(row.browser_version)}"`,
        `"${escapeCsvValue(row.os)}"`,
        `"${escapeCsvValue(row.os_version)}"`,
        `"${escapeCsvValue(row.referrer)}"`,
        `"${escapeCsvValue(row.full_referrer)}"`,
        `"${escapeCsvValue(row.source)}"`,
        `"${escapeCsvValue(row.utm_source)}"`,
        `"${escapeCsvValue(row.utm_medium)}"`,
        `"${escapeCsvValue(row.utm_campaign)}"`,
      ].join(","),
    ),
  ];

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="analytics-${safeCode}-${period}.csv"`,
  );
  return res.status(200).send(csvRows.join("\n"));
}
