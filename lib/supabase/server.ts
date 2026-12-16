import {
  createServerClient as createSupabaseServerClient,
  type CookieOptions,
} from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { serialize } from "cookie";
import type { NextApiRequest, NextApiResponse } from "next";
import type { GetServerSidePropsContext } from "next";
import type { Database } from "@/types/database";

function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase public environment variables are not configured");
  }
  return { url, anonKey };
}

// Helper to append Set-Cookie headers without overwriting existing ones
function appendSetCookies(
  res: NextApiResponse | GetServerSidePropsContext["res"],
  newCookies: string[],
) {
  if (newCookies.length === 0) return;
  const existing = res.getHeader("Set-Cookie");
  let cookies: string[];

  if (!existing) {
    cookies = [];
  } else if (Array.isArray(existing)) {
    cookies = existing.map(String);
  } else {
    cookies = [String(existing)];
  }

  cookies.push(...newCookies);
  res.setHeader("Set-Cookie", cookies);
}

function serializeSupabaseCookie(
  name: string,
  value: string,
  options?: CookieOptions,
): string {
  return serialize(name, value, {
    path: options?.path || "/",
    domain: options?.domain,
    maxAge: options?.maxAge,
    expires: options?.expires,
    httpOnly: options?.httpOnly ?? false,
    secure: options?.secure ?? process.env.NODE_ENV === "production",
    sameSite:
      (options?.sameSite as "lax" | "strict" | "none" | boolean | undefined) ??
      "lax",
  });
}

function getAllRequestCookies(
  cookiesObj: Partial<Record<string, string>> | undefined,
): { name: string; value: string }[] {
  if (!cookiesObj) return [];
  const result: { name: string; value: string }[] = [];
  for (const [name, value] of Object.entries(cookiesObj)) {
    if (typeof value === "string") {
      result.push({ name, value });
    }
  }
  return result;
}

/**
 * Returns true if the public Supabase URL and anon key are configured.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

/**
 * Returns true if the service role key is configured for server-side privileged operations.
 */
export function isServiceRoleConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

// Service role client for privileged operations (e.g., increment_click_count, shared analytics)
// This bypasses RLS and must ONLY be called from server-side API routes / getServerSideProps.
export function createServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// For API routes (uses anon key - respects RLS)
export function createApiClient(req: NextApiRequest, res: NextApiResponse) {
  const { url, anonKey } = getSupabasePublicConfig();
  return createSupabaseServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return getAllRequestCookies(req.cookies);
      },
      setAll(cookiesToSet) {
        const serialized = cookiesToSet.map(({ name, value, options }) =>
          serializeSupabaseCookie(name, value, options),
        );
        appendSetCookies(res, serialized);
      },
    },
  });
}

// For getServerSideProps
export function createServerClient(
  req: GetServerSidePropsContext["req"],
  res: GetServerSidePropsContext["res"],
) {
  const { url, anonKey } = getSupabasePublicConfig();
  return createSupabaseServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return getAllRequestCookies(
          req.cookies as Partial<Record<string, string>> | undefined,
        );
      },
      setAll(cookiesToSet) {
        const serialized = cookiesToSet.map(({ name, value, options }) =>
          serializeSupabaseCookie(name, value, options),
        );
        appendSetCookies(res, serialized);
      },
    },
  });
}
