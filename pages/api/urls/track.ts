import type { NextApiRequest, NextApiResponse } from "next";
import {
  createApiClient,
  createServiceRoleClient,
  isServiceRoleConfigured,
} from "@/lib/supabase/server";
import type { InsertClickEvent } from "@/types/database";
import {
  hashIP,
  detectDeviceType,
  detectBrowser,
  detectOS,
  parseReferrerDomain,
  getClientIP,
  getGeoDataWithFallback,
} from "@/lib/url-utils";
import {
  checkRateLimit,
  getRateLimitHeaders,
  RateLimits,
} from "@/lib/rate-limit";

interface ShortUrlTrackData {
  id: string;
  original_url: string;
  is_active: boolean;
  expires_at: string | null;
}

const ALLOWED_SOURCE_TYPES = new Set(["direct", "qr", "api"]);
const SELF_REFERRER_HOSTS = new Set([
  "aigl.ink",
  "www.aigl.ink",
  "articleideagenerator.com",
  "www.articleideagenerator.com",
]);

function sanitizeOptionalString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function isSelfReferrer(ref: string | null): boolean {
  if (!ref) return false;
  try {
    const parsed = new URL(ref);
    return SELF_REFERRER_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // Track endpoint - NO AUTH REQUIRED
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Rate limiting - 100 requests per minute per IP
  const ip = getClientIP(
    req.headers as Record<string, string | string[] | undefined>,
    req.socket.remoteAddress,
  );
  const rateLimit = checkRateLimit(ip, RateLimits.track);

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

  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const body = req.body as Record<string, unknown>;
  const code = sanitizeOptionalString(body.code, 64);

  if (!code) {
    return res.status(400).json({ error: "URL code is required" });
  }

  // Use service role client when available so uniqueness checks & inserts work
  // under strict RLS (click_events SELECT/INSERT are restricted for non-owners).
  const hasServiceRole = isServiceRoleConfigured();
  const db = hasServiceRole
    ? createServiceRoleClient()
    : createApiClient(req, res);

  // Get the short URL
  const { data: shortUrl, error: urlError } = await db
    .from("short_urls")
    .select("id, original_url, is_active, expires_at")
    .eq("code", code)
    .single<ShortUrlTrackData>();

  if (urlError || !shortUrl) {
    return res.status(404).json({ error: "Short URL not found" });
  }

  if (
    !shortUrl.is_active ||
    (shortUrl.expires_at && new Date(shortUrl.expires_at) < new Date())
  ) {
    return res.status(410).json({ error: "Short URL is no longer active" });
  }

  const userAgent =
    typeof req.headers["user-agent"] === "string"
      ? req.headers["user-agent"]
      : "";

  // Prioritize the real external referrer captured in body over req.headers.referer,
  // because fetch('/api/urls/track') automatically sends Referer: https://aigl.ink/r/<code>
  const bodyReferrer = sanitizeOptionalString(body.referrer, 2048);
  const headerReferrer =
    typeof req.headers.referer === "string"
      ? sanitizeOptionalString(req.headers.referer, 2048)
      : null;

  let requestReferrer: string | null = null;
  if (bodyReferrer && !isSelfReferrer(bodyReferrer)) {
    requestReferrer = bodyReferrer;
  } else if (headerReferrer && !isSelfReferrer(headerReferrer)) {
    requestReferrer = headerReferrer;
  }

  // Get geo data with fallback for local dev
  const geo = await getGeoDataWithFallback(
    req.headers as Record<string, string | string[] | undefined>,
    ip,
  );

  // Compute IP hash and use validated fingerprint or IP hash for uniqueness
  const ipHash = hashIP(ip);
  const cleanFingerprint = sanitizeOptionalString(body.fingerprint, 128);
  const fingerprintToCheck = cleanFingerprint || ipHash;

  const rawSourceType = sanitizeOptionalString(body.sourceType, 16);
  const validatedSourceType =
    rawSourceType && ALLOWED_SOURCE_TYPES.has(rawSourceType)
      ? rawSourceType
      : "direct";

  // Check if this is a unique click (by fingerprint/IP hash in last 24 hours)
  let isUnique = true;
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: existingClicks } = await db
    .from("click_events")
    .select("id")
    .eq("short_url_id", shortUrl.id)
    .eq("fingerprint", fingerprintToCheck)
    .gte("timestamp", oneDayAgo)
    .limit(1);

  isUnique = !existingClicks || existingClicks.length === 0;

  // Create click event
  const clickEvent: InsertClickEvent = {
    short_url_id: shortUrl.id,
    ip_hash: ipHash,
    user_agent: userAgent.substring(0, 500),
    fingerprint: fingerprintToCheck,
    country: geo.country,
    city: geo.city,
    region: geo.region,
    device_type: detectDeviceType(userAgent),
    browser: detectBrowser(userAgent),
    os: detectOS(userAgent),
    referrer: requestReferrer,
    referrer_domain: parseReferrerDomain(requestReferrer),
    utm_source: sanitizeOptionalString(body.utmSource, 200),
    utm_medium: sanitizeOptionalString(body.utmMedium, 200),
    utm_campaign: sanitizeOptionalString(body.utmCampaign, 200),
    source_type: validatedSourceType,
  };

  const { error: insertError } = await db
    .from("click_events")
    .insert(clickEvent as never);

  if (insertError) {
    console.error("Error tracking click:", insertError);
  }

  // Increment click counts using service role client (required for service_role-only function)
  if (hasServiceRole) {
    try {
      // eslint-disable-next-line
      await (db.rpc as any)("increment_click_count", {
        url_id: shortUrl.id,
        is_unique: isUnique,
      });
    } catch (rpcError) {
      console.error("Error incrementing click count:", rpcError);
    }
  }

  return res.status(200).json({
    originalUrl: shortUrl.original_url,
    tracked: !insertError,
  });
}
