# CueCard AI

**An Autonomous Video-to-Action Engine Powered by Gemini** — turning passive YouTube videos into verified **Travel Routes**, **Kitchen Prep Checklists & Timers**, and **Fact-Check Receipts** with 3D emoji flip cards and convertible actions (**Zepto**, **Blinkit**, **Swiggy**, **Uber**, **Google Maps**, **Calendar `.ics`**) across **Web (Chrome MV3 Side Panel + In-Page Drawer)**, **Android (Share-Target PWA)**, and **iOS (PWA / Shortcut Deep Link)**.

## Local Development Commands

### 1. First-Time Setup (Zero API Keys Required)

```bash
cd /Users/rajesh.godavarthi.s.n/Documents/projects/cuecards
npm install
npm run dev
```

`npm run dev` builds `@cuecard/shared` automatically (`predev`) and runs both services concurrently:
- **UI (380px Web & Mobile PWA):** `http://localhost:5173`
- **API (Hono + Node.js):** `http://localhost:8787`

### 2. Run Services Individually or on Mobile LAN

```bash
# Run only the API server (port 8787, auto-reloads on edits)
npm run dev -w @cuecard/api

# Run only the Vite UI (port 5173)
npm run dev -w @cuecard/ui

# Expose UI on your local Wi-Fi IP to test on Android / iOS phones
npm run dev -w @cuecard/ui -- --host
```

### 3. Enable Live Gemini & Google Places Grounding (Optional)

```bash
cp .env.example .env
```

Edit `.env` at the repo root (loaded automatically by `apps/api`):

```env
PROVIDER_MODE=auto
GEMINI_API_KEY=your_gemini_key
GOOGLE_MAPS_API_KEY=your_google_maps_places_key
```

When `GEMINI_API_KEY` is set, `/api/analyze` and `/api/ask` automatically switch to **Live Mode**; when absent, **Demo Mode** runs with curated Bengaluru Travel, Kitchen, and Fact-Check timelines plus `<100ms` Video-ID caching.

### 4. Build, Typecheck & Test

```bash
# Run full typecheck across @cuecard/shared, @cuecard/api, and @cuecard/ui
npm run typecheck

# Run unit & API integration tests
npm test

# Build all packages (shared + API + PWA dist + Chrome MV3 dist-extension)
npm run build

# Build & zip the Chrome MV3 Side Panel extension bundle
npm run pack:extension
```

### 5. Quick API Smoke Checks

```bash
curl -s http://localhost:8787/health
curl -s -X POST http://localhost:8787/api/analyze -H "Content-Type: application/json" -d '{"url":"https://www.youtube.com/watch?v=blrFood2026"}'
curl -s -X POST http://localhost:8787/api/ask -H "Content-Type: application/json" -d '{"videoId":"blrFood2026","question":"Which cafes are open now?"}'
curl -s -X POST http://localhost:8787/api/dispatch -H "Content-Type: application/json" -d '{"videoId":"blrFood2026","target":"commerce_cart","provider":"zepto"}'
```

## Sponsor-a-video (optional, Razorpay)

Disabled by default. When enabled, the first person to open a video nobody has processed can **sponsor** it (₹10 by default); after that everyone gets the results for free. To try it locally with Razorpay **test mode**:

1. Create keys in the Razorpay Dashboard (Test Mode → Account & Settings → API Keys) and set `BILLING_ENABLED=true`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` in `.env` (see `.env.example`).
2. `npm run dev`, then open any non-demo video. The deck shows a **Sponsor** card that opens the hosted checkout page (`/pay`).
3. Pay with Razorpay's test card/UPI details. The checkout callback applies the sponsorship immediately; for the webhook, expose the API with a tunnel (ngrok/Cloudflare) and add `https://<tunnel>/api/billing/webhook` in Dashboard → Webhooks (events `payment.captured`, `order.paid`).

On Cloud Run set `BILLING_STORE=firestore` (enable Firestore in Native mode first) so sponsorships and the shared results survive restarts, and provide the Razorpay secrets via Secret Manager.

## Loading the Chrome MV3 Side Panel & In-Page Pill

1. Build & pack the extension bundle:
   ```bash
   npm run pack:extension
   ```
   Outputs:
   - Unpacked folder: `apps/ui/dist-extension/`
   - Shareable zip: `dist/cuecard-sidepanel-mv3.zip`
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `apps/ui/dist-extension`.
3. Open any `youtube.com/watch` video:
   - Click the floating **✦ Ask CueCard** pill on the YouTube page for the docked in-page drawer, **or**
   - Click the pinned **CueCard AI** icon in the Chrome toolbar to open Chrome's native Side Panel.

## Mobile Setup (Android & iOS)

- **Android:** Install the PWA from Chrome (`Add to Home Screen`) to register the Web Share Target (`Share → CueCard AI` inside the YouTube app).
- **iOS:** Open in Safari → `Share → Add to Home Screen`. Use `?url=<youtube_link>` (via an Apple Shortcut) or the 1-tap clipboard paste button in the top bar.

## Architecture & Sequence Diagrams

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Mermaid diagrams covering the cross-platform system architecture, extraction/cache pipeline, bidirectional YouTube sync, and Zepto/Blinkit/Swiggy convertible action flows.

## Deploying to Google Cloud Run (`cuecard-ai`)

```bash
gcloud config set project cuecard-ai
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# One-command build & deploy from repo root (uses Artifact Registry automatically)
gcloud run deploy cuecard-api \
  --source . \
  --project cuecard-ai \
  --region asia-south1 \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 3 \
  --memory 512Mi \
  --timeout 120 \
  --set-env-vars "PROVIDER_MODE=auto,GEMINI_MODEL=gemini-3.8-flash,CACHE_DIR=/tmp/cuecard-cache,GEMINI_API_KEY=YOUR_GEMINI_API_KEY"
```

*(For production, store `GEMINI_API_KEY` in Secret Manager and replace it in `--set-env-vars` with `--set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"`.)*

## Cloud Run URL  https://cuecard-api-948023159186.asia-south1.run.app
