/** @type {import('next').NextConfig} */
const runtimeCaching = [
  {
    urlPattern: /^https:\/\/fonts\.(?:gstatic)\.com\/.*/i,
    handler: "CacheFirst",
    options: {
      cacheName: "google-fonts-webfonts",
      expiration: {
        maxEntries: 8,
        maxAgeSeconds: 365 * 24 * 60 * 60,
      },
    },
  },
  {
    urlPattern: /^https:\/\/fonts\.(?:googleapis)\.com\/.*/i,
    handler: "StaleWhileRevalidate",
    options: {
      cacheName: "google-fonts-stylesheets",
      expiration: {
        maxEntries: 8,
        maxAgeSeconds: 7 * 24 * 60 * 60,
      },
    },
  },
  {
    urlPattern: ({ url }) =>
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === self.origin &&
      (url.pathname.startsWith("/api/") ||
        url.pathname.startsWith("/auth/") ||
        url.pathname.startsWith("/r/") ||
        url.pathname.startsWith("/dashboard") ||
        url.pathname.startsWith("/analytics/")),
    handler: "NetworkOnly",
  },
  {
    urlPattern: ({ url }) =>
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === self.origin &&
      /\.(?:eot|otf|ttc|ttf|woff|woff2)$/i.test(url.pathname),
    handler: "StaleWhileRevalidate",
    options: {
      cacheName: "static-font-assets",
      expiration: {
        maxEntries: 16,
        maxAgeSeconds: 7 * 24 * 60 * 60,
      },
    },
  },
  {
    urlPattern: ({ url }) =>
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === self.origin &&
      /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i.test(url.pathname),
    handler: "StaleWhileRevalidate",
    options: {
      cacheName: "static-image-assets",
      expiration: {
        maxEntries: 64,
        maxAgeSeconds: 24 * 60 * 60,
      },
    },
  },
  {
    urlPattern: ({ url }) =>
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === self.origin &&
      /\.(?:js|css)$/i.test(url.pathname),
    handler: "StaleWhileRevalidate",
    options: {
      cacheName: "static-assets",
      expiration: {
        maxEntries: 64,
        maxAgeSeconds: 24 * 60 * 60,
      },
    },
  },
];

const withPWA = require("next-pwa")({
  dest: "public",
  register: true,
  disable: process.env.NODE_ENV === "development",
  skipWaiting: true,
  runtimeCaching,
});

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://www.googletagmanager.com https://va.vercel-scripts.com https://vitals.vercel-insights.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "img-src 'self' data: blob: https://images.unsplash.com https://*.googleusercontent.com https://www.google-analytics.com https://www.googletagmanager.com",
  "connect-src 'self' data: blob: https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://region1.google-analytics.com https://vitals.vercel-insights.com https://va.vercel-scripts.com https://staticimgly.com https://*.staticimgly.com https://cdn.jsdelivr.net https://unpkg.com",
  "worker-src 'self' blob:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(self), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
];

const nextConfig = {
  reactStrictMode: true,
  // Internationalization configuration
  i18n: {
    locales: ["en"],
    defaultLocale: "en",
    localeDetection: false,
  },
  webpack: (config, { webpack }) => {
    // onnxruntime-web (used by @imgly/background-removal) emits pre-minified ESM
    // (.min.*.mjs) files containing `import.meta`. Mark them as already minimized
    // so Next.js 14's SWC/Terser minifier skips re-parsing them as classic scripts.
    config.plugins.push({
      apply(compiler) {
        compiler.hooks.thisCompilation.tap(
          "SkipPreminifiedOnnxAssets",
          (compilation) => {
            compilation.hooks.processAssets.tap(
              {
                name: "SkipPreminifiedOnnxAssets",
                stage:
                  webpack.Compilation.PROCESS_ASSETS_STAGE_PRE_PROCESS,
              },
              (assets) => {
                for (const name of Object.keys(assets)) {
                  if (/ort\..*\.min\.[^/]*\.mjs$/i.test(name)) {
                    compilation.updateAsset(name, assets[name], (info) => ({
                      ...info,
                      minimized: true,
                    }));
                  }
                }
              },
            );
          },
        );
      },
    });
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

module.exports = withPWA(nextConfig);
