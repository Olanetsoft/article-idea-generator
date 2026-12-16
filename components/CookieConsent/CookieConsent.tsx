"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";

const CONSENT_KEY = "cookie-consent";

export type ConsentPreferences = {
  necessary: boolean; // Always true, can't be disabled
  analytics: boolean;
  marketing: boolean;
};

const DEFAULT_PREFERENCES: ConsentPreferences = {
  necessary: true,
  analytics: false,
  marketing: false,
};

export function getConsentPreferences(): ConsentPreferences | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(CONSENT_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    // Ignore
  }
  return null;
}

export function hasConsented(): boolean {
  return getConsentPreferences() !== null;
}

export function hasAnalyticsConsent(): boolean {
  const prefs = getConsentPreferences();
  return prefs?.analytics ?? false;
}

export default function CookieConsent() {
  const [showBanner, setShowBanner] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [openedFromSettings, setOpenedFromSettings] = useState(false);
  const [preferences, setPreferences] =
    useState<ConsentPreferences>(DEFAULT_PREFERENCES);
  const bannerRef = useRef<HTMLDivElement>(null);
  const rejectButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Check if user has already made a choice
    const existing = getConsentPreferences();
    if (!existing) {
      // Small delay to avoid layout shift on initial load
      const timer = setTimeout(() => setShowBanner(true), 1000);
      return () => clearTimeout(timer);
    }
  }, []);

  // Allow Footer "Cookie Settings" button to open preferences directly without reloading
  useEffect(() => {
    const handleOpenSettings = () => {
      const existing = getConsentPreferences();
      setPreferences(existing || DEFAULT_PREFERENCES);
      setOpenedFromSettings(existing !== null);
      setShowSettings(true);
      setShowBanner(true);
      requestAnimationFrame(() => bannerRef.current?.focus());
    };

    window.addEventListener("open-cookie-settings", handleOpenSettings);
    return () =>
      window.removeEventListener("open-cookie-settings", handleOpenSettings);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      if (showSettings && openedFromSettings) {
        setShowBanner(false);
        setShowSettings(false);
        setOpenedFromSettings(false);
      } else if (showSettings) {
        // Escape from settings goes back to the simple banner view
        setShowSettings(false);
      } else {
        // No dismiss-without-choice path exists; guide focus to Reject All
        rejectButtonRef.current?.focus();
      }
    }
  };

  const savePreferences = (prefs: ConsentPreferences) => {
    const previous = getConsentPreferences();
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify(prefs));
    } catch {
      // Restricted storage: still dismiss banner for this session
    }
    setShowBanner(false);
    setShowSettings(false);
    setOpenedFromSettings(false);
    // Dispatch event so other components can react (e.g. _app enables
    // analytics on grant without needing a reload)
    window.dispatchEvent(new CustomEvent("consent-updated", { detail: prefs }));
    // Only reload when revoking previously granted consent, to tear down
    // already-loaded tracking scripts
    const revoked =
      previous !== null &&
      ((previous.analytics && !prefs.analytics) ||
        (previous.marketing && !prefs.marketing));
    if (revoked) {
      window.location.reload();
    }
  };

  const acceptAll = () => {
    savePreferences({
      necessary: true,
      analytics: true,
      marketing: true,
    });
  };

  const rejectAll = () => {
    savePreferences({
      necessary: true,
      analytics: false,
      marketing: false,
    });
  };

  const saveCustom = () => {
    savePreferences(preferences);
  };

  if (!showBanner) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 p-4 transition-all duration-200">
      <div
        ref={bannerRef}
        role="dialog"
        aria-label="Cookie consent"
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="max-w-4xl mx-auto bg-white dark:bg-dark-card border border-zinc-200 dark:border-dark-border rounded-xl shadow-2xl overflow-hidden focus:outline-none"
      >
          {!showSettings ? (
            // Simple banner view
            <div className="p-4 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-white mb-1">
                    🍪 We value your privacy
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    We use cookies to enhance your experience, analyze site
                    traffic, and for marketing. You can customize your
                    preferences or accept all.{" "}
                    <Link
                      href="/privacy"
                      className="text-violet-600 dark:text-violet-400 hover:underline"
                    >
                      Learn more
                    </Link>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 sm:flex-nowrap">
                  <button
                    type="button"
                    onClick={() => setShowSettings(true)}
                    className="px-4 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-dark-hover rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                  >
                    Customize
                  </button>
                  <button
                    type="button"
                    ref={rejectButtonRef}
                    onClick={rejectAll}
                    className="px-4 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 border border-zinc-300 dark:border-dark-border hover:bg-zinc-100 dark:hover:bg-dark-hover rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                  >
                    Reject All
                  </button>
                  <button
                    type="button"
                    onClick={acceptAll}
                    className="px-4 py-2.5 text-sm font-medium text-white bg-violet-600 hover:bg-violet-700 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-dark-card"
                  >
                    Accept All
                  </button>
                </div>
              </div>
            </div>
          ) : (
            // Settings view
            <div className="p-4 sm:p-6 max-h-[70vh] overflow-y-auto overscroll-contain">
              <h3 className="text-lg font-semibold text-zinc-900 dark:text-white mb-4">
                Cookie Preferences
              </h3>

              <div className="space-y-4">
                {/* Necessary cookies */}
                <div className="flex items-start justify-between p-3 bg-zinc-50 dark:bg-dark-hover rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium text-zinc-900 dark:text-white">
                      Necessary
                    </p>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      Essential for the website to function. Cannot be disabled.
                    </p>
                  </div>
                  <div className="ml-4">
                    <span className="text-sm text-zinc-500">Always on</span>
                  </div>
                </div>

                {/* Analytics cookies */}
                <div className="flex items-start justify-between p-3 bg-zinc-50 dark:bg-dark-hover rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium text-zinc-900 dark:text-white">
                      Analytics
                    </p>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      Help us understand how visitors interact with our website
                      (Google Analytics, link click tracking, geolocation).
                    </p>
                  </div>
                  <div className="ml-4">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={preferences.analytics}
                      aria-label="Analytics cookies"
                      onClick={() =>
                        setPreferences((p) => ({
                          ...p,
                          analytics: !p.analytics,
                        }))
                      }
                      className="p-2.5 -m-2.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    >
                      <span
                        aria-hidden="true"
                        className={`relative block w-12 h-6 rounded-full transition-colors ${
                          preferences.analytics
                            ? "bg-violet-600"
                            : "bg-zinc-300 dark:bg-zinc-600"
                        }`}
                      >
                        <span
                          className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                            preferences.analytics
                              ? "translate-x-7"
                              : "translate-x-1"
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>

                {/* Marketing cookies */}
                <div className="flex items-start justify-between p-3 bg-zinc-50 dark:bg-dark-hover rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium text-zinc-900 dark:text-white">
                      Marketing
                    </p>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      Used to deliver personalized ads and track ad performance.
                    </p>
                  </div>
                  <div className="ml-4">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={preferences.marketing}
                      aria-label="Marketing cookies"
                      onClick={() =>
                        setPreferences((p) => ({
                          ...p,
                          marketing: !p.marketing,
                        }))
                      }
                      className="p-2.5 -m-2.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    >
                      <span
                        aria-hidden="true"
                        className={`relative block w-12 h-6 rounded-full transition-colors ${
                          preferences.marketing
                            ? "bg-violet-600"
                            : "bg-zinc-300 dark:bg-zinc-600"
                        }`}
                      >
                        <span
                          className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${
                            preferences.marketing
                              ? "translate-x-7"
                              : "translate-x-1"
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 mt-6">
                <button
                  type="button"
                  onClick={() => {
                    if (openedFromSettings) {
                      setShowBanner(false);
                      setShowSettings(false);
                      setOpenedFromSettings(false);
                    } else {
                      setShowSettings(false);
                    }
                  }}
                  className="px-4 py-2.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-dark-hover rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  {openedFromSettings ? "Cancel" : "Back"}
                </button>
                <button
                  type="button"
                  onClick={saveCustom}
                  className="px-4 py-2.5 text-sm font-medium text-white bg-violet-600 hover:bg-violet-700 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-dark-card"
                >
                  Save Preferences
                </button>
              </div>
            </div>
          )}
      </div>
    </div>
  );
}
