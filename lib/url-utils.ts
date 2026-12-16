// Shared utilities for URL shortener and analytics
import crypto from "crypto";

// Re-export shared detection utilities for backward compatibility
// All detection logic lives in lib/shared/detection.ts
export {
  detectDeviceType,
  detectBrowser,
  detectOS,
  parseReferrer,
  isValidUrl,
  extractTitleFromUrl,
  normalizeUrl,
} from "@/lib/shared/detection";

// ============================================================================
// Privacy Utilities
// ============================================================================

/**
 * Hash IP address for privacy (only store hash, not actual IP).
 * Uses HMAC-SHA256 keyed with IP_HASH_SECRET when configured so IPv4 addresses
 * cannot be reversed via precomputed rainbow tables.
 */
export function hashIP(ip: string): string {
  const secret = process.env.IP_HASH_SECRET;
  if (secret) {
    return crypto
      .createHmac("sha256", secret)
      .update(ip)
      .digest("hex")
      .substring(0, 16);
  }
  return crypto.createHash("sha256").update(ip).digest("hex").substring(0, 16);
}

// ============================================================================
// IP Validation Utilities (Pure JS - safe if imported transitively)
// ============================================================================

function parseIPv4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    octets.push(n);
  }
  return octets;
}

function isValidIPv6(ip: string): boolean {
  // Strip optional zone id is NOT permitted in outbound geo URLs
  if (ip.includes("%") || ip.length > 45) return false;
  // Handle IPv4-mapped IPv6 e.g. ::ffff:192.0.2.128
  const lastColon = ip.lastIndexOf(":");
  if (ip.includes(".") && lastColon !== -1) {
    const v4Part = ip.slice(lastColon + 1);
    if (!parseIPv4Octets(v4Part)) return false;
    const prefix = ip.slice(0, lastColon);
    return isValidIPv6(`${prefix}:0:0`);
  }

  const doubleColonParts = ip.split("::");
  if (doubleColonParts.length > 2) return false;

  const groups: string[] = [];
  for (const side of doubleColonParts) {
    if (side === "") continue;
    const sideGroups = side.split(":");
    for (const g of sideGroups) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return false;
      groups.push(g);
    }
  }

  if (doubleColonParts.length === 2) {
    return groups.length < 8;
  }
  return groups.length === 8;
}

export function isValidIP(ip: string): boolean {
  if (!ip || typeof ip !== "string") return false;
  return parseIPv4Octets(ip) !== null || isValidIPv6(ip);
}

function isPrivateOrReservedIPv4(octets: number[]): boolean {
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && octets[2] === 2) return true; // TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && octets[2] === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && octets[2] === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast & reserved (224.0.0.0+)
  return false;
}

/**
 * Returns true if the IP is invalid, loopback, private, link-local, or reserved.
 */
export function isPrivateOrReservedIP(ip: string): boolean {
  if (!isValidIP(ip)) return true;

  const v4 = parseIPv4Octets(ip);
  if (v4) {
    return isPrivateOrReservedIPv4(v4);
  }

  const lower = ip.toLowerCase();
  // Unspecified or loopback
  if (lower === "::" || lower === "::1" || /^0+(:0+)*:0*1?$/.test(lower)) {
    return true;
  }
  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  if (lower.startsWith("::ffff:")) {
    const mappedV4 = parseIPv4Octets(lower.slice(7));
    if (mappedV4) return isPrivateOrReservedIPv4(mappedV4);
    return true;
  }
  // Unique Local Addresses (fc00::/7) and Link-Local (fe80::/10) and Multicast (ff00::/8)
  const firstGroup = lower.split(":")[0];
  if (firstGroup) {
    const firstHex = parseInt(firstGroup, 16);
    if ((firstHex & 0xfe00) === 0xfc00) return true; // fc00::/7
    if ((firstHex & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((firstHex & 0xff00) === 0xff00) return true; // ff00::/8
  }

  return false;
}

// ============================================================================
// Referrer Utilities
// ============================================================================

/**
 * Parse referrer domain from full URL
 * @deprecated Use parseReferrer from @/lib/shared/detection instead
 */
export function parseReferrerDomain(referrer: string | null): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

// ============================================================================
// Request Utilities
// ============================================================================

function firstHeaderValue(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * Get client IP from request headers.
 * Prefers Vercel's trusted x-real-ip header when running on Vercel, and
 * validates extracted candidates to prevent header injection.
 */
export function getClientIP(
  headers: Record<string, string | string[] | undefined>,
  socketAddress?: string,
): string {
  // On Vercel, x-real-ip is set by the edge proxy and cannot be spoofed by clients
  const realIp = firstHeaderValue(headers["x-real-ip"])?.trim();
  if (realIp && isValidIP(realIp)) {
    return realIp;
  }

  const forwarded = firstHeaderValue(headers["x-forwarded-for"]);
  if (typeof forwarded === "string") {
    const candidates = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter((part) => isValidIP(part));
    if (candidates.length > 0) {
      return candidates[0];
    }
  }

  if (socketAddress && isValidIP(socketAddress.trim())) {
    return socketAddress.trim();
  }

  return "unknown";
}

/**
 * Get geo data from Vercel edge headers (only trusted on Vercel runtime)
 */
export function getGeoData(
  headers: Record<string, string | string[] | undefined>,
) {
  if (process.env.VERCEL !== "1") {
    return { country: null, city: null, region: null };
  }

  return {
    country: firstHeaderValue(headers["x-vercel-ip-country"]) || null,
    city: firstHeaderValue(headers["x-vercel-ip-city"]) || null,
    region: firstHeaderValue(headers["x-vercel-ip-country-region"]) || null,
  };
}

// ============================================================================
// IP Geolocation (Fallback for non-Vercel environments)
// ============================================================================

export interface GeoLocation {
  country: string | null;
  countryName: string | null;
  city: string | null;
  region: string | null;
  latitude: number | null;
  longitude: number | null;
}

/**
 * Fetch geolocation data from a geo-IP provider
 * Use this as fallback when Vercel headers aren't available
 *
 * Privacy note: By default, uses HTTPS providers. Set ENABLE_PLAINTEXT_GEOIP=true
 * to allow unencrypted ip-api.com fallback (not recommended in production).
 * Configure GEOIP_PROVIDER_URL to use a custom HTTPS geo-IP provider.
 */
export async function fetchGeoLocation(ip: string): Promise<GeoLocation> {
  // Reject invalid, private, loopback, link-local, and reserved IPs (SSRF protection)
  if (isPrivateOrReservedIP(ip)) {
    return emptyGeoLocation();
  }

  try {
    // Determine geo-IP provider URL
    // Priority: 1) Custom GEOIP_PROVIDER_URL, 2) HTTPS provider, 3) HTTP fallback if explicitly enabled
    // PRIVACY: User IPs are sent to the geo provider. Use HTTPS to protect in transit.
    // Set GEOIP_PROVIDER_URL for a custom provider, or ENABLE_PLAINTEXT_GEOIP=true for unencrypted fallback.
    const encodedIp = encodeURIComponent(ip);
    let geoUrl: string;
    const customProvider = process.env.GEOIP_PROVIDER_URL;
    const allowPlaintext = process.env.ENABLE_PLAINTEXT_GEOIP === "true";

    if (customProvider) {
      // Use custom provider URL (should include {ip} placeholder)
      geoUrl = customProvider.replace("{ip}", encodedIp);
    } else if (allowPlaintext) {
      // Explicit opt-in for unencrypted ip-api.com (free tier, HTTP only)
      geoUrl = `http://ip-api.com/json/${encodedIp}?fields=status,country,countryCode,regionName,city,lat,lon`;
    } else {
      // Default: Use ipapi.co (HTTPS, free tier: 1000 req/day)
      geoUrl = `https://ipapi.co/${encodedIp}/json/`;
    }

    const response = await fetch(
      geoUrl,
      { signal: AbortSignal.timeout(2000) }, // 2s timeout
    );

    if (!response.ok) {
      return emptyGeoLocation();
    }

    const data = await response.json();

    // Handle error responses from different providers
    if (data.status === "fail" || data.error) {
      return emptyGeoLocation();
    }

    // Normalize response fields (ip-api.com vs ipapi.co vs custom)
    return {
      country: data.countryCode || data.country_code || data.country || null,
      countryName: data.country || data.country_name || null,
      city: data.city || null,
      region: data.regionName || data.region || null,
      latitude: data.lat || data.latitude || null,
      longitude: data.lon || data.longitude || null,
    };
  } catch (error) {
    // Silently fail - geo data is optional
    console.error("Geo lookup failed:", error);
    return emptyGeoLocation();
  }
}

function emptyGeoLocation(): GeoLocation {
  return {
    country: null,
    countryName: null,
    city: null,
    region: null,
    latitude: null,
    longitude: null,
  };
}

/**
 * Get geo data with geo-IP fallback
 * First checks Vercel headers, falls back to API lookup
 */
export async function getGeoDataWithFallback(
  headers: Record<string, string | string[] | undefined>,
  ip: string,
): Promise<GeoLocation> {
  // First try Vercel headers (instant, no rate limit)
  const vercelGeo = getGeoData(headers);

  if (vercelGeo.country) {
    return {
      country: vercelGeo.country,
      countryName: null, // Vercel doesn't provide full name
      city: vercelGeo.city,
      region: vercelGeo.region,
      latitude: null,
      longitude: null,
    };
  }

  // Fallback to geo-IP API for local dev or non-Vercel hosting
  return fetchGeoLocation(ip);
}
