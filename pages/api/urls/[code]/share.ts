import { NextApiRequest, NextApiResponse } from "next";
import { createApiClient } from "@/lib/supabase/server";
import { nanoid } from "nanoid";
import { SITE_URL } from "@/lib/constants";
import { getClientIP } from "@/lib/url-utils";
import {
  checkRateLimit,
  getRateLimitHeaders,
  RateLimits,
} from "@/lib/rate-limit";

interface ShareToken {
  token: string;
  created_at: string;
  expires_at: string | null;
  is_active: boolean;
}

interface ShortUrlRow {
  id: string;
  user_id: string | null;
  code: string;
}

const MAX_EXPIRES_IN_HOURS = 8760; // 1 year

function getCanonicalBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || SITE_URL;
  return configured.replace(/\/+$/, "");
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // Rate limiting - 15 requests per minute per IP
  const ip = getClientIP(
    req.headers as Record<string, string | string[] | undefined>,
    req.socket.remoteAddress,
  );
  const rateLimit = checkRateLimit(ip, RateLimits.share);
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
  const { code } = req.query;

  if (typeof code !== "string") {
    return res.status(400).json({ error: "Invalid code" });
  }

  // Verify user is authenticated
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // Get the short URL and verify ownership
  const { data: shortUrlData, error: urlError } = await supabase
    .from("short_urls")
    .select("id, user_id, code")
    .eq("code", code)
    .single();

  if (urlError || !shortUrlData) {
    return res.status(404).json({ error: "URL not found" });
  }

  const shortUrl = shortUrlData as unknown as ShortUrlRow;

  if (shortUrl.user_id !== user.id) {
    return res.status(403).json({ error: "You do not own this URL" });
  }

  const baseUrl = getCanonicalBaseUrl();

  // POST: Create a new share token
  if (req.method === "POST") {
    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const { expiresIn } = body;

    // Calculate expiration if provided (must be finite positive number <= 1 year)
    let expiresAt: string | null = null;
    if (expiresIn !== undefined && expiresIn !== null) {
      if (
        typeof expiresIn !== "number" ||
        !Number.isFinite(expiresIn) ||
        expiresIn <= 0 ||
        expiresIn > MAX_EXPIRES_IN_HOURS
      ) {
        return res.status(400).json({
          error: `expiresIn must be between 1 and ${MAX_EXPIRES_IN_HOURS} hours`,
        });
      }
      const expirationDate = new Date(Date.now() + expiresIn * 60 * 60 * 1000);
      expiresAt = expirationDate.toISOString();
    }

    const token = nanoid(21);

    const shareTable = supabase.from("analytics_share_tokens");
    const insertData = {
      short_url_id: shortUrl.id,
      token,
      expires_at: expiresAt,
    };
    const { data: shareTokenData, error: createError } = await (
      shareTable.insert(insertData as never) as ReturnType<
        typeof shareTable.insert
      >
    )
      .select()
      .single();

    if (createError) {
      console.error("Error creating share token:", createError);
      return res.status(500).json({ error: "Failed to create share token" });
    }

    const shareToken = shareTokenData as ShareToken;
    const shareUrl = `${baseUrl}/analytics/shared/${token}`;

    return res.status(201).json({
      token: shareToken.token,
      shareUrl,
      expiresAt: shareToken.expires_at,
      createdAt: shareToken.created_at,
    });
  }

  // GET: Get all share tokens for this URL
  if (req.method === "GET") {
    const shareTable = supabase.from("analytics_share_tokens");
    const { data: tokens, error: fetchError } = await (
      shareTable
        .select("token, created_at, expires_at, is_active")
        .eq("short_url_id" as never, shortUrl.id) as unknown as ReturnType<
        typeof shareTable.select
      >
    ).order("created_at", { ascending: false });

    if (fetchError) {
      console.error("Error fetching share tokens:", fetchError);
      return res.status(500).json({ error: "Failed to fetch share tokens" });
    }

    const tokensWithUrls = (tokens as ShareToken[]).map((t) => ({
      ...t,
      shareUrl: `${baseUrl}/analytics/shared/${t.token}`,
    }));

    return res.status(200).json({ tokens: tokensWithUrls });
  }

  // DELETE: Revoke a share token
  if (req.method === "DELETE") {
    const body =
      req.body && typeof req.body === "object" && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const { token } = body;

    if (typeof token !== "string" || !token.trim()) {
      return res.status(400).json({ error: "Token is required" });
    }

    const shareTable = supabase.from("analytics_share_tokens");
    const { error: deleteError } = await (
      shareTable
        .delete()
        .eq("short_url_id" as never, shortUrl.id) as ReturnType<
        typeof shareTable.delete
      >
    ).eq("token" as never, token.trim());

    if (deleteError) {
      console.error("Error deleting share token:", deleteError);
      return res.status(500).json({ error: "Failed to revoke share token" });
    }

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
