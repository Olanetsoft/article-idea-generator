/**
 * Safe redirect path validation to prevent open redirects and protocol injection.
 * Only permits same-origin relative paths starting with a single "/".
 */

function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export function sanitizeRedirectPath(
  rawPath: string | null | undefined,
  fallback: string = "/tools",
): string {
  if (!rawPath || typeof rawPath !== "string") {
    return fallback;
  }

  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/")) {
    return fallback;
  }

  // Reject protocol-relative (//), backslash (/\evil.com), control chars, or explicit schemes
  if (
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("://") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }

  // Also validate single-decoded form to catch encoded slashes/backslashes (e.g. /%5cevil.com)
  const decoded = safeDecode(trimmed);
  if (
    !decoded ||
    !decoded.startsWith("/") ||
    decoded.startsWith("//") ||
    decoded.includes("\\") ||
    decoded.includes("://") ||
    /[\u0000-\u001F\u007F]/.test(decoded)
  ) {
    return fallback;
  }

  // Final URL parser check against a dummy origin
  try {
    const parsed = new URL(trimmed, "https://example.invalid");
    if (parsed.origin !== "https://example.invalid") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
