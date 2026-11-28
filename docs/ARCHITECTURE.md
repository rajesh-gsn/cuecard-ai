# CueCard AI — Architecture & Sequence Diagrams

This document captures the implemented architecture, data flows, and interaction sequences across `packages/shared`, `apps/api`, and `apps/ui`.

---

## 1. End-to-End System Architecture

```mermaid
flowchart LR
  subgraph Clients["Cross-Platform Clients (380px Unified UI)"]
    EXT_INPAGE["YouTube In-Page Drawer (Ask CueCard Pill)"]
    EXT_PANEL["Chrome MV3 Side Panel (chrome.sidePanel)"]
    PWA_AND["Android Share-Target PWA (manifest.webmanifest)"]
    PWA_IOS["iOS Safari / Shortcut PWA (?url= & Paste)"]
  end

  subgraph UI["apps/ui (React + TypeScript + Tailwind)"]
    ASK["AskBar (Ask CueCard Q&A)"]
    DECK["3D Flip Emoji CueCard Deck (Travel, Kitchen, Receipt)"]
    BRIDGE["playerBridge.ts (Bidirectional Sync)"]
    FALLBACK["standaloneFallback.ts (Zero-Backend Resilience)"]
    EXPORT["ExportDrawer.tsx (1-Click MCP Dispatch)"]
  end

  subgraph Shared["packages/shared (@cuecard/shared)"]
    SCHEMAS["schemas.ts (Zod Polymorphic Schemas)"]
    YT["youtube.ts (URL/ID Parser)"]
    ACTIONS["actions.ts (Zepto, Blinkit, Swiggy, Uber, Maps)"]
    EXPORTERS["export.ts (GeoJSON, Markdown, ICS)"]
  end

  subgraph API["apps/api (Hono + Node.js)"]
    ROUTER["app.ts (/health, /api/demos, /api/analyze, /api/ask, /api/dispatch)"]
    CACHE["TimelineCache (Memory + Disk JSON)"]
    DEMO["demo.ts (Curated + Dynamic Demo Mode)"]
    GEMINI["gemini.ts (Native Video + Search Grounding)"]
    PLACES["places.ts (Google Places + Hype Filter)"]
    ASK_API["ask.ts (Grounded Q&A)"]
    MCP["dispatch.ts (MCP Tool Call Bus)"]
  end

  EXT_INPAGE --> BRIDGE
  EXT_PANEL --> BRIDGE
  PWA_AND --> UI
  PWA_IOS --> UI

  UI --> Shared
  ROUTER --> Shared
  UI --> ROUTER
  UI -. "Network Fallback" .-> FALLBACK

  ROUTER --> CACHE
  ROUTER --> DEMO
  ROUTER --> GEMINI
  GEMINI --> PLACES
  ROUTER --> ASK_API
  ROUTER --> MCP
```

---

## 2. Video Extraction, Reality-Check Gate & Cache Sequence

```mermaid
sequenceDiagram
  autonumber
  participant U as User / YouTube Tab
  participant UI as apps/ui (React + api.ts)
  participant API as apps/api (/api/analyze)
  participant C as TimelineCache
  participant G as Gemini Video + Search Grounding
  participant P as Google Places + Hype Filter
  participant D as Demo Extractor

  U->>UI: Open video or paste YouTube URL
  UI->>API: POST /api/analyze { url, forceRefresh }
  API->>API: extractYouTubeVideoId(url)

  alt Cache Hit (forceRefresh = false)
    API->>C: get(videoId)
    C-->>API: Cached CueTimeline
    API-->>UI: 200 CueTimeline (cacheHit=true, <100ms)
  else Cache Miss
    alt effectiveMode == "live" (GEMINI_API_KEY set)
      API->>G: Step 1: Summarize YouTube URL (MEDIA_RESOLUTION_LOW, LOW thinking)
      G-->>API: Timestamped Video Summary (videoSummary)
      API->>G: Step 2: Summary -> Structured Cue Cards JSON
      G-->>API: Structured ActionNodes (Travel, Kitchen, Receipt)
      API->>P: verifyTravelCards(cards)
      P-->>API: Verified hours, coordinates & CLOSED Hype Warnings
    else effectiveMode == "demo" (Zero-Key Mode)
      API->>D: runDemoExtractor(videoId)
      D-->>API: Curated or synthesized 3-lens CueTimeline
    end
    API->>C: set(timeline)
    API-->>UI: 200 CueTimeline (cacheHit=false)
  end

  UI->>U: Render 3D Emoji Flip Cue Cards + AskBar
```

---

## 3. Ask CueCard & Bidirectional YouTube Sync Sequence

```mermaid
sequenceDiagram
  autonumber
  participant U as User
  participant ASK as AskBar.tsx
  participant API as /api/ask (or standaloneAsk)
  participant BR as playerBridge.ts
  participant YT as YouTube Page (content.js / IFrame)

  U->>ASK: Ask question (e.g. "What's open?" or "Ingredients?")
  ASK->>API: POST /api/ask { videoId, question }
  API-->>ASK: Grounded answer + Timestamp Citations

  U->>ASK: Tap citation chip or "Jump MM:SS" on Cue Card
  ASK->>BR: seekYouTubeHost(startSec)

  alt In-Page YouTube Drawer (?mode=inpage)
    BR->>YT: window.parent.postMessage(CUECARD_SEEK)
  else Chrome MV3 Side Panel
    BR->>YT: chrome.tabs.sendMessage(CUECARD_SEEK)
  else Mobile / Web PWA
    BR->>YT: YouTube IFrame postMessage(seekTo)
  end

  YT->>YT: video.currentTime = startSec & play()
  YT-->>BR: timeupdate -> YOUTUBE_TIME_UPDATE(seconds)
  BR-->>U: Highlight active Cue Card in deck
```

---

## 4. 3D Flip & Convertible Real-World Action Flow

```mermaid
flowchart TD
  DECK["CueCard Deck (Front Face: Emoji + Timestamp + Quick Pills)"]

  DECK -->|"Flip Kitchen Card"| K_BACK["Kitchen Back Face: Cart & Steps"]
  K_BACK -->|"Select Provider"| QC{"Quick-Commerce Provider"}
  QC -->|"Zepto"| ZEPTO["zeptonow.com/search + commerce-mcp"]
  QC -->|"Blinkit"| BLINKIT["blinkit.com/s + commerce-mcp"]
  QC -->|"Swiggy Instamart"| SWIGGY["swiggy.com/instamart/search + commerce-mcp"]

  DECK -->|"Flip Travel Card"| T_BACK["Travel Back Face: Ride, Dine & Map"]
  T_BACK --> HYPE{"Hype Filter Status"}
  HYPE -->|"OPEN_NOW / UNVERIFIED"| T_OPEN["Enable Google Maps, Uber Ride & Swiggy Dineout"]
  HYPE -->|"CLOSED"| T_CLOSED["Allow Google Maps; Block Uber Ride & Swiggy Dineout"]

  DECK -->|"Flip Receipt Card"| R_BACK["Receipt Back Face: Claim, Summary & Citations"]
  R_BACK --> R_ACT["Copy Fact-Check Receipt or Open Official Source"]

  DECK -->|"1-Click Export Drawer"| MCP["MCP Dispatch Bus (/api/dispatch)"]
  MCP --> EXP1["commerce_cart (commerce-mcp)"]
  MCP --> EXP2["maps_route (.geojson + Google Maps multi-stop)"]
  MCP --> EXP3["grocery_tasks (Markdown checklist)"]
  MCP --> EXP4["calendar_ics (RFC 5545 .ics + calendar-mcp)"]
```
