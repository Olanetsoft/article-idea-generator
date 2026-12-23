[![CI](https://github.com/Olanetsoft/article-idea-generator/actions/workflows/ci.yml/badge.svg)](https://github.com/Olanetsoft/article-idea-generator/actions/workflows/ci.yml) [![GitHub issues](https://img.shields.io/github/issues/Olanetsoft/article-idea-generator)](https://github.com/Olanetsoft/article-idea-generator/issues) [![GitHub forks](https://img.shields.io/github/forks/Olanetsoft/article-idea-generator)](https://github.com/Olanetsoft/article-idea-generator/network) [![GitHub stars](https://img.shields.io/github/stars/Olanetsoft/article-idea-generator)](https://github.com/Olanetsoft/article-idea-generator/stargazers) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

# [Article Idea Generator](https://www.articleideagenerator.com/)

Turn a rough topic into publish-ready article titles, abstracts, cover images, and shareable links — completely free, no account required.

Powered by **OpenAI GPT-4o-mini** and bundled with **9 free creator & developer tools** plus a **Saved Workspace** to keep your best ideas organized.

<p align="center">
  <img src="./public/screenshot-light.png" alt="Article Idea Generator — Light Mode" width="49%" />
  <img src="./public/screenshot-dark.png" alt="Article Idea Generator — Dark Mode" width="49%" />
</p>

---

## Features

### AI Article Idea Generator
- **GPT-4o-mini Title Generation** — Enter any topic or keyword (or use voice input) to stream 4 fresh title suggestions
- **SEO & Clickbait Mode** — Toggle between clean editorial titles and high-CTR SEO headlines
- **SEO Character Counter** — Live character indicators highlighting the ideal 50–60 character SEO sweet spot
- **One-Click Abstract Drafting** — Generate a concise intro abstract for any title and copy as Markdown or plain text
- **Connected Creator Workflow** — Send any generated title or abstract straight into **Cover Image Generator**, **Title Case Converter**, or **Word Counter** in one click
- **Saved Workspace (`/dashboard/saved`)** — Bookmark favorite titles, abstracts, and reusable cover image presets with live search, filter tabs, JSON export/import backup, and per-account local storage
- **Recent Searches & Social Sharing** — Quick history of your last 5 topics plus direct sharing to X/Twitter and LinkedIn

### 9 Free Creator Tools ([Browse Tools Hub](https://www.articleideagenerator.com/tools))

<p align="center">
  <img src="./public/screenshot-tools.png" alt="Article Idea Generator — Categorized Tools Hub" width="88%" />
</p>

| Category | Tool | Highlights |
| :--- | :--- | :--- |
| **Writing & SEO** | **[Title Case Converter](https://www.articleideagenerator.com/tools/title-case)** | 16 case styles (AP, Chicago, APA, camelCase, snake_case, kebab-case, etc.), live auto-detection, one-click copy, `?text=` deep links |
| **Writing & SEO** | **[Word Counter](https://www.articleideagenerator.com/tools/word-counter)** | Words, characters, sentences, paragraphs, reading & speaking time, top keyword density, `?text=` deep links |
| **Images & Media** | **[Cover Image Generator](https://www.articleideagenerator.com/tools/cover-image-generator)** | 24+ gradient presets, background image + CSS/Canvas filters & color overlay (in **Style Tab**), 12 pattern overlays, 8 themes, 30+ dev icons, 8 quick templates, 15 platform sizes (single or batch ZIP), reusable presets saved to Saved Workspace, `?title=` & `?preset=` deep links |
| **Images & Media** | **[Background Remover](https://www.articleideagenerator.com/tools/background-remover)** | 100% client-side AI background removal (images never leave your device); transparent PNG, solid color, custom image, or blur background modes |
| **Links & Sharing** | **[URL Shortener](https://www.articleideagenerator.com/tools/url-shortener)** | Free short links on [`aigl.ink`](https://aigl.ink), QR code handoff, plus optional Google sign-in dashboard (`/dashboard`) for click analytics, geo maps, referrers, UTM tracking, shared read-only links, and CSV/JSON exports |
| **Links & Sharing** | **[QR Code Generator](https://www.articleideagenerator.com/tools/qr-code-generator)** | 17+ QR types (URL, WiFi, vCard, social, crypto payments), custom colors, logos, frames, batch CSV/multi-URL ZIP export, PNG/SVG/JPEG download, optional scan tracking |
| **Links & Sharing** | **[Buy Me a Malt](https://buymeamalt.com/)** | Let readers support your work with local treats, naira checkout, and direct withdrawals to a Nigerian bank — built for creators in Nigeria and across Africa |
| **Documents & Dev** | **[PDF Signer](https://www.articleideagenerator.com/tools/pdf-signer)** | 100% private client-side PDF signing & form filling (files never leave your browser). Built-in **Try Sample PDF** button, draw/type/upload signatures, auto-derived initials, text/date/checkbox fields, shapes, highlights, image stamps, multi-page support, undo/redo (`Ctrl+Z`/`Ctrl+Y`), keyboard shortcuts, and sticky mobile action bar |
| **Documents & Dev** | **[JSON Formatter](https://www.articleideagenerator.com/tools/json-formatter)** | Format, minify, and validate JSON with line/column error locations, customizable indentation (2/4/8 spaces or tabs), structure stats, and file upload/download |

### Platform & Accessibility
- **Light & Dark Mode** with crisp WCAG AA contrast and `Space Grotesk` + `Inter` typography via `next/font/google`
- **Accessible by Default** — WAI-ARIA `tablist` keyboard navigation, focus-trapped modals (`Escape` dismiss), skip-to-content links, and touch-friendly 44×44px mobile targets
- **PWA Support** — Installable progressive web app with offline asset caching
- **Privacy & Security** — GDPR cookie consent controls, strict security headers, server-only API keys, HMAC-SHA256 IP hashing for analytics, and `/llms.txt` for AI assistants

---

## Quick Usage Guide

### 1. Generate & Save Article Ideas
1. Visit [articleideagenerator.com](https://www.articleideagenerator.com/).
2. Enter a topic or keyword and optionally toggle **SEO & Clickbait Feature**.
3. Press **Enter** or click the submit arrow to generate 4 title ideas.
4. Click any title to copy it, **Save** it to your [Saved Workspace](/dashboard/saved), draft an **Abstract**, or send it directly to **Cover Image Generator**, **Title Case**, or **Word Counter**.

### 2. Sign a PDF Privately
1. Open [/tools/pdf-signer](https://www.articleideagenerator.com/tools/pdf-signer).
2. Drop any PDF (up to 50MB) or click **Try Sample PDF** to test immediately.
3. Click **Create Signature** (draw, type in 5 cursive styles, or upload an image), click anywhere on the document to place it, drag/resize as needed, and click **Download Signed PDF**.
4. **Keyboard shortcuts**: `Ctrl/Cmd+Z` (Undo), `Ctrl/Cmd+Y` (Redo), `Delete`/`Backspace` (Remove), `Arrow keys` (Move 1px; hold `Shift` for 10px), `Escape` (Deselect).

### 3. Design a Blog Cover Image
1. Open [/tools/cover-image-generator](https://www.articleideagenerator.com/tools/cover-image-generator) (or click **Create Cover** from any generated title).
2. **Content Tab** — Title, subtitle, author, and dev icon or custom logo.
3. **Style Tab** — Gradients, custom colors, background image upload with brightness/contrast/saturation/blur/grayscale filters & color overlay, patterns, and fonts.
4. **Layout Tab** — Theme layout, alignment, padding, and border radius.
5. **Export Tab** — Pick any of 15 platform sizes (or custom dimensions), click **Save Settings** to keep a reusable preset in your Saved Workspace, and download a single PNG or all sizes at once.

---

## Tech Stack

- **Framework**: Next.js 14 (`pages` router) + React 18 + TypeScript 5
- **Styling & Motion**: Tailwind CSS + Framer Motion + `next/font/google` (`Inter` & `Space Grotesk`)
- **AI**: OpenAI GPT-4o-mini (streaming SSE responses)
- **Client-Side Processing**: `pdf-lib`, `pdfjs-dist`, `signature_pad`, `@imgly/background-removal`, `qrcode`, `jszip`
- **Auth & Link Analytics**: Supabase (PostgreSQL + RLS + Google OAuth) & Recharts
- **Testing & CI**: Playwright E2E tests + GitHub Actions CI + Vercel deployment
- **Short Domain**: [aigl.ink](https://aigl.ink)

---

## Local Development

### Requirements
- **Node.js 18+** (Node 20 LTS recommended)
- **OpenAI API key** (required for AI title & abstract generation; all 8 client-side tools work without it)

### Setup

```bash
git clone https://github.com/Olanetsoft/article-idea-generator.git
cd article-idea-generator
cp .env.example .env.local
# Add your OPENAI_API_KEY (and optional Supabase keys) to .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment Variables

See [`.env.example`](./.env.example) for the complete annotated template.

**Required for AI generation (server-only — never prefix with `NEXT_PUBLIC_`):**
- `OPENAI_API_KEY` — OpenAI API key from [platform.openai.com](https://platform.openai.com/account/api-keys)

**Optional (for URL Shortener analytics & Google OAuth):**
- `NEXT_PUBLIC_SUPABASE_URL` — Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Your Supabase anon/public key
- `SUPABASE_SERVICE_ROLE_KEY` — Server-only Supabase service role key (required for click tracking, anonymous URL creation, and shared analytics links under strict RLS)
- `IP_HASH_SECRET` — Server-only 32-byte random hex secret (`openssl rand -hex 32`) for keyed HMAC-SHA256 visitor IP hashing
- `NEXT_PUBLIC_SITE_URL` — Canonical site URL for OAuth redirects and share links (e.g. `http://localhost:3000`)
- `NEXT_PUBLIC_GA_MEASUREMENT_ID` — Optional Google Analytics 4 measurement ID

See [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md) for detailed Supabase setup instructions.

### Scripts & Testing

```bash
npm run dev          # Start local dev server
npm run typecheck    # Run TypeScript type check (tsc --noEmit)
npm run lint         # Run ESLint (next lint)
npm run build        # Create production build
npm run test:e2e     # Run Playwright E2E suite against production build
```

To run Playwright E2E tests locally for the first time:

```bash
npx playwright install chromium
npm run build
npm run test:e2e
```

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request. Every PR is automatically checked by GitHub Actions CI (`typecheck`, `lint`, `build`, and Playwright E2E tests).

## Contributors

[![Contributors](https://contrib.rocks/image?repo=Olanetsoft/article-idea-generator)](https://github.com/Olanetsoft/article-idea-generator/graphs/contributors)

## License

MIT
