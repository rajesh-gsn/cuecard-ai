# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

CueCard AI turns YouTube videos into structured "cue cards" (Travel routes, Kitchen prep checklists, Fact-Check receipts) with exportable/dispatchable actions. One React UI ships as a Vite web app/PWA (Android share-target, iOS home-screen) and as a Chrome MV3 extension (side panel + in-page drawer on youtube.com). See `README.md` for setup/deploy and `docs/ARCHITECTURE.md` for Mermaid diagrams.

## Commands

npm workspaces monorepo (`packages/*`, `apps/*`); Node 24 is assumed (Dockerfile uses `node:24-slim`, and `config.ts` uses `process.loadEnvFile`). Run from repo root:

```bash
npm install
npm run dev            # builds @cuecard/shared (predev), then API :8787 + UI :5173 concurrently
npm run dev -w @cuecard/api     # API only (tsx watch)
npm run dev -w @cuecard/ui -- --host   # UI on LAN for phone testing
npm run typecheck      # shared + api + ui
npm test               # shared + api (node:test via tsx)
npm run build          # shared + api + ui PWA + extension build
npm run pack:extension # builds extension -> apps/ui/dist-extension, zips to dist/ AND docs/downloads/
```

Run a single test file: `npx tsx --test apps/api/src/api.test.ts` (or `packages/shared/src/shared.test.ts`). Filter by name: add `--test-name-pattern="<regex>"`.

There is no linter configured.

## Architecture

Three workspaces; the dependency direction is `shared` ← `api`, `shared` ← `ui`.

- **`packages/shared` (`@cuecard/shared`)** — Zod schemas (`schemas.ts`: polymorphic `CueTimeline`/card types and the Analyze/Ask/Dispatch request schemas), YouTube URL/ID parsing, action URL builders (Zepto/Blinkit/Swiggy/Uber/Maps), and exporters (GeoJSON/Markdown/ICS). It is consumed from its **built `dist/`** (`main`/`exports` point at `dist`), so after editing it you must rebuild (`npm run build -w @cuecard/shared`) for api/ui to see changes — `npm run dev` only does this once at startup.
- **`apps/api` (Hono on Node)** — routes all live in `src/app.ts` (`/health`, `/api/demos`, `/api/analyze`, `/api/ask`, `/api/dispatch`); it also serves `apps/ui/dist` statically when present (this is how the Cloud Run container serves both UI and API from one process).
  - **Demo vs live mode** is decided in `config.ts` (`effectiveMode`): live only when `GEMINI_API_KEY` is set (regardless of `PROVIDER_MODE`, `live` without a key falls back to demo). `.env` is loaded from cwd or `../../.env`.
  - `/api/analyze` flow: `TimelineCache` (memory + disk JSON in `CACHE_DIR`) → live extractors in `providers/gemini.ts` (summary-first by default, `deepScan` uses full video; transcript logic in `providers/transcript.ts`) → `providers/places.ts` verifies travel cards via Google Places. If the live extractor throws, it falls back to `providers/demo.ts` and sets `fallbackReason` **without caching**. A cached demo result is treated as stale when running live (except for preset demo video IDs), and a cached transcript/summary result is re-run when `deepScan` is requested.
  - `/api/ask` and `/api/dispatch` reuse the cached timeline (or synthesize a demo one); `mcp/dispatch.ts` turns a card + target/provider into an action payload.
- **`apps/ui` (React 19 + Tailwind 4 + Vite)** — `lib/api.ts` talks to the API; base URL is `VITE_API_BASE`, else same-origin (Vite proxies `/api` and `/health` to :8787), else `http://localhost:8787` when running as a `chrome-extension:` page. `lib/standaloneFallback.ts` provides a zero-backend implementation of analyze/ask/dispatch used when the API is unreachable (health reports `effectiveMode: 'standalone'`) — keep it behaviorally in sync with the API demo providers. `lib/playerBridge.ts` handles two-way sync with the YouTube player via `chrome.tabs`/`runtime` messaging; the in-page drawer is the same UI loaded with `?mode=inpage`.
- **Chrome extension** — hand-written files in `apps/ui/extension/` (`manifest.json`, `background.js` service worker, `content.js` injecting the "Ask CueCard" pill/drawer). They are not bundled: `vite build --mode extension` builds the UI to `dist-extension/` with relative base and a plugin copies `extension/` and `public/icons` into it. Host permissions cover youtube.com and the deployed Cloud Run API. Extension pages call the Cloud Run URL by default (`EXTENSION_API_BASE` in `lib/api.ts`); to test against a local API build with `VITE_API_BASE=http://localhost:8787 npm run build:extension -w @cuecard/ui`. The side panel is enabled per tab only on youtube.com watch/shorts/live pages (`background.js`). Nothing is analyzed until the user presses Sync, which analyzes a 2-minute window from the playhead (`startSec`/`windowSec` on `/api/analyze`; cards keep absolute video seconds, results cache per window under `videoId@startSec`).

### Sponsor-a-video (Razorpay)

Off unless `BILLING_ENABLED=true`. The model: the first person to open an unprocessed video **sponsors** it (flat `PRICE_INR`, default ₹10); that pays for `MAX_WINDOWS` (30) two-minute stretches, after which **everyone** gets the stored results free. Another sponsorship adds another 30. Code is in `apps/api/src/billing/`: `routes.ts` (`/api/billing/{config,quote,order,verify,webhook}`, the hosted `/pay` checkout page in `payPage.ts`, and the gates), `entitlements.ts` (one record per **video**, not per user: `maxWindows` grows per sponsorship, `windows` are distinct processed stretches), `razorpay.ts` (orders via `fetch`, HMAC signature checks, no SDK), `docStore.ts` (memory/file/Firestore).

`/api/analyze` order matters: (1) serve any stored result for free, (2) otherwise `checkCanProcess` requires a sponsorship with capacity left (else 402), (3) process and count the window. On sponsored videos the server **ignores `forceRefresh` and `deepScan`** (otherwise anyone could spend the sponsor's money) and the UI hides those buttons when `/health` reports `billingEnabled`. `/api/ask` and `/api/dispatch` require the video to have been sponsored. The 3 demo presets are always free. There is no user identity. A 402 becomes `PaymentRequiredError` in the UI, which shows a sponsor card, polls `/api/billing/quote` and resumes Sync when paid. Checkout opens in a normal tab because extension pages can't load `checkout.js`.

Stored results (`TimelineCache`) use Firestore when `BILLING_STORE=firestore` (key `v1__videoId@windowStart`, 30-day freshness; bump `CACHE_VERSION` after prompt changes), else local JSON files. Production needs Firestore (Cloud Run's disk is ephemeral) and Razorpay secrets from Secret Manager. Policy pages live in `docs/` and `apps/ui/public/` (identical copies with `[PLACEHOLDERS]` to fill in; keep them in sync).

## Gotchas

- `pack:extension` also overwrites the committed `docs/downloads/cuecard-sidepanel-mv3.zip` (served by the GitHub Pages site in `docs/`), which shows up as a modified file in git.
- Deployment: `Dockerfile` (multi-stage, port 8080) and `cloudbuild.yaml` target Cloud Run service `cuecard-api` in `asia-south1`; `GEMINI_API_KEY` should come from Secret Manager in production.
- `.env` at the repo root holds local keys and is untracked; copy from `.env.example`.
