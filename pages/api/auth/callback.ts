import { NextApiRequest, NextApiResponse } from "next";
import { createServerClient } from "@supabase/ssr";
import { serialize } from "cookie";
import { sanitizeRedirectPath } from "@/lib/redirect-utils";

/**
 * Normalize query param that could be string | string[] | undefined to a single string
 */
function normalizeQueryParam(
  param: string | string[] | undefined,
): string | undefined {
  if (param === undefined) return undefined;
  if (Array.isArray(param)) return param[0];
  return param;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error("Auth callback failed: Supabase env vars are not configured");
    res.redirect(303, "/?error=auth_config_error");
    return;
  }

  // Normalize query params - handle string | string[] | undefined
  const code = normalizeQueryParam(req.query.code);
  const rawNext = normalizeQueryParam(req.query.next);
  const next = sanitizeRedirectPath(rawNext, "/auth/redirect");

  if (code) {
    const cookiesToSetLater: string[] = [];

    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          const cookies: { name: string; value: string }[] = [];
          for (const [name, value] of Object.entries(req.cookies)) {
            if (value) cookies.push({ name, value });
          }
          return cookies;
        },
        setAll(cookiesToSet) {
          const serializedCookies = cookiesToSet.map(
            ({ name, value, options }) =>
              serialize(name, value, {
                path: options?.path || "/",
                // IMPORTANT: Auth tokens must NOT be httpOnly so browser client can read them
                httpOnly: false,
                secure: process.env.NODE_ENV === "production",
                sameSite:
                  (options?.sameSite as "lax" | "strict" | "none") || "lax",
                maxAge: options?.maxAge,
              }),
          );
          cookiesToSetLater.push(...serializedCookies);
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);

    // Set cookies BEFORE redirect
    if (cookiesToSetLater.length > 0) {
      res.setHeader("Set-Cookie", cookiesToSetLater);
    }

    if (!error) {
      res.redirect(303, next);
      return;
    }

    console.error("Auth callback error:", error);
  }

  // Redirect to error page or home
  res.redirect(303, "/?error=auth_callback_error");
}
