import type { NextApiRequest, NextApiResponse } from "next";
import {
  createApiClient,
  createServiceRoleClient,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type { InsertShortUrl, ShortUrl } from "@/types/database";
import { nanoid } from "nanoid";
import { extractTitleFromUrl, isValidUrl, getClientIP } from "@/lib/url-utils";
import {
  checkRateLimit,
  getRateLimitHeaders,
  RateLimits,
} from "@/lib/rate-limit";
import { MAX_URL_LENGTH, MAX_TITLE_LENGTH } from "@/lib/analytics/constants";

// Generate a short code
function generateShortCode(length: number = 6): string {
  return nanoid(length);
}

const SHORT_URL_BASE = "https://aigl.ink/r";
const SHORT_URL_HOSTS = new Set(["aigl.ink", "www.aigl.ink"]);
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  if (!isSupabaseConfigured()) {
    if (req.method === "GET" || req.method === "DELETE") {
      return res.status(401).json({ error: "Authentication required" });
    }
    if (req.method === "POST") {
      return res
        .status(503)
        .json({ error: "URL shortening service is not configured" });
    }
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabase = createApiClient(req, res);

  // Get current user (optional for POST, required for GET/DELETE)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // =========================================================================
  // POST: Create a new short URL (NO AUTH REQUIRED)
  // Anyone can create short URLs - auth is optional for associating with account
  // =========================================================================
  if (req.method === "POST") {
    // Rate limiting - 10 URLs per minute per IP
    const ip = getClientIP(
      req.headers as Record<string, string | string[] | undefined>,
      req.socket.remoteAddress,
    );
    const rateLimit = checkRateLimit(ip, RateLimits.createUrl);

    const rateLimitHeaders = getRateLimitHeaders(rateLimit);
    Object.entries(rateLimitHeaders).forEach(([key, value]) => {
      res.setHeader(key, value);
    });

    if (!rateLimit.success) {
      return res.status(429).json({
        error: "Too many URLs created. Please try again later.",
        retryAfter: Math.ceil((rateLimit.resetTime - Date.now()) / 1000),
      });
    }

    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({ error: "Invalid request body" });
    }

    const { originalUrl, title, expiresAt } = req.body as Record<
      string,
      unknown
    >;

    if (typeof originalUrl !== "string" || !originalUrl.trim()) {
      return res.status(400).json({ error: "Original URL is required" });
    }

    const trimmedUrl = originalUrl.trim();
    if (trimmedUrl.length > MAX_URL_LENGTH) {
      return res.status(400).json({
        error: `URL must be under ${MAX_URL_LENGTH} characters`,
      });
    }

    if (!isValidUrl(trimmedUrl)) {
      return res.status(400).json({ error: "Invalid URL format" });
    }

    // Prevent self-shortening redirect loops
    try {
      const parsed = new URL(trimmedUrl);
      if (SHORT_URL_HOSTS.has(parsed.hostname.toLowerCase())) {
        return res
          .status(400)
          .json({ error: "Cannot shorten an already shortened aigl.ink URL" });
      }
    } catch {
      return res.status(400).json({ error: "Invalid URL format" });
    }

    // Validate optional title
    let sanitizedTitle: string;
    if (typeof title === "string" && title.trim()) {
      sanitizedTitle = title.trim().slice(0, MAX_TITLE_LENGTH);
    } else {
      sanitizedTitle = extractTitleFromUrl(trimmedUrl).slice(
        0,
        MAX_TITLE_LENGTH,
      );
    }

    // Validate optional expiresAt
    let validatedExpiresAt: string | null = null;
    if (expiresAt !== undefined && expiresAt !== null && expiresAt !== "") {
      if (typeof expiresAt !== "string") {
        return res.status(400).json({ error: "Invalid expiration date" });
      }
      const parsedExpiry = new Date(expiresAt);
      if (
        Number.isNaN(parsedExpiry.getTime()) ||
        parsedExpiry.getTime() <= Date.now()
      ) {
        return res
          .status(400)
          .json({ error: "Expiration date must be a valid future timestamp" });
      }
      validatedExpiresAt = parsedExpiry.toISOString();
    }

    // Authenticated users write via RLS client; anonymous creations use service role
    // so RLS stays strict (auth.uid() IS NOT NULL) while public rate-limited creation works.
    const writeClient =
      !user && isServiceRoleConfigured() ? createServiceRoleClient() : supabase;

    // Insert with collision retry on Postgres unique violation (23505) to avoid TOCTOU races
    const maxAttempts = 5;
    let created: ShortUrl | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const code = generateShortCode();
      const newUrl: InsertShortUrl = {
        code,
        original_url: trimmedUrl,
        title: sanitizedTitle,
        user_id: user?.id || null,
        expires_at: validatedExpiresAt,
      };

      const { data, error } = await writeClient
        .from("short_urls")
        .insert(newUrl as never)
        .select()
        .single<ShortUrl>();

      if (!error && data) {
        created = data;
        break;
      }

      // Retry only on unique code collision
      if (error && (error as { code?: string }).code === "23505") {
        lastError = error;
        continue;
      }

      lastError = error;
      break;
    }

    if (!created) {
      console.error("Error creating short URL:", lastError);
      return res.status(500).json({ error: "Failed to create short URL" });
    }

    return res.status(201).json({
      id: created.id,
      code: created.code,
      shortUrl: `${SHORT_URL_BASE}/${created.code}`,
      originalUrl: created.original_url,
      title: created.title,
      createdAt: created.created_at,
    });
  }

  // =========================================================================
  // GET: List user's URLs (AUTH REQUIRED - analytics feature)
  // Only authenticated users can view their link history
  // =========================================================================
  if (req.method === "GET") {
    if (!user) {
      return res.status(401).json({
        error: "Sign in to view your link history and analytics",
      });
    }

    // Clamp limit to [1, 100] and offset >= 0 to prevent negative range 500s
    const parsedLimit = Number(singleQueryParam(req.query.limit));
    const parsedOffset = Number(singleQueryParam(req.query.offset));
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit >= 1
        ? Math.min(Math.floor(parsedLimit), 100)
        : 50;
    const offset =
      Number.isFinite(parsedOffset) && parsedOffset >= 0
        ? Math.floor(parsedOffset)
        : 0;

    const { data, error, count } = await supabase
      .from("short_urls")
      .select("*", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1)
      .returns<ShortUrl[]>();

    if (error) {
      console.error("Error fetching URLs:", error);
      return res.status(500).json({ error: "Failed to fetch URLs" });
    }

    const rows = data || [];

    // Compute per-URL QR scan counts in a single batch query
    const qrCounts = new Map<string, number>();
    if (rows.length > 0) {
      const ids = rows.map((r) => r.id);
      const { data: qrEvents } = await supabase
        .from("click_events")
        .select("short_url_id")
        .in("short_url_id", ids)
        .eq("source_type", "qr")
        .returns<Array<{ short_url_id: string }>>();

      if (qrEvents) {
        for (const ev of qrEvents) {
          qrCounts.set(
            ev.short_url_id,
            (qrCounts.get(ev.short_url_id) || 0) + 1,
          );
        }
      }
    }

    return res.status(200).json({
      urls: rows.map((url) => ({
        id: url.id,
        code: url.code,
        shortUrl: `${SHORT_URL_BASE}/${url.code}`,
        originalUrl: url.original_url,
        title: url.title,
        createdAt: url.created_at,
        expiresAt: url.expires_at,
        isActive: url.is_active,
        totalClicks: url.total_clicks,
        uniqueClicks: url.unique_clicks,
        qrScanCount: qrCounts.get(url.id) || 0,
      })),
      total: count,
    });
  }

  // =========================================================================
  // DELETE: Delete a URL (AUTH REQUIRED - must own the URL)
  // Supports ?id=<uuid> (primary) or ?code=<code> (backward-compatible)
  // =========================================================================
  if (req.method === "DELETE") {
    if (!user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const id = singleQueryParam(req.query.id);
    const code = singleQueryParam(req.query.code);

    if (!id && !code) {
      return res.status(400).json({ error: "URL ID is required" });
    }

    if (id && !UUID_REGEX.test(id)) {
      return res.status(400).json({ error: "Invalid URL ID format" });
    }

    let deleteQuery = supabase
      .from("short_urls")
      .delete({ count: "exact" })
      .eq("user_id", user.id);

    if (id) {
      deleteQuery = deleteQuery.eq("id", id);
    } else if (code) {
      deleteQuery = deleteQuery.eq("code", code);
    }

    const { error, count } = await deleteQuery;

    if (error) {
      console.error("Error deleting URL:", error);
      return res.status(500).json({ error: "Failed to delete URL" });
    }

    if (!count) {
      return res.status(404).json({ error: "URL not found" });
    }

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
