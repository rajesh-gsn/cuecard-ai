import {
  buildGroceryChecklistMarkdown,
  buildQuickCommerceCart,
  buildTimelineIcs,
  buildTravelRouteExport,
  extractYouTubeVideoId,
  formatTimestamp,
  toCanonicalYouTubeUrl,
  type AskResponse,
  type CueCard,
  type CueTimeline,
  type DispatchResult,
  type DispatchTarget,
  type QuickCommerceProviderType,
} from '@cuecard/shared';
import type { DemoPreset } from './api.js';

export const STANDALONE_PRESETS: DemoPreset[] = [
  {
    id: 'blrFood2026',
    label: 'Bengaluru Food & Claims',
    badge: 'All 3 Lenses',
    videoId: 'blrFood2026',
    url: toCanonicalYouTubeUrl('blrFood2026'),
    description: 'MTR 1924 + Vidyarthi Bhavan route, Ghee Roast recipe & RBI UPI Lite receipt.',
  },
  {
    id: 'ktnChef2026',
    label: '20m Kitchen Prep',
    badge: 'Kitchen + Receipt',
    videoId: 'ktnChef2026',
    url: toCanonicalYouTubeUrl('ktnChef2026'),
    description: 'Pepper Paneer + Filter Kaapi grocery checklist, timers & chicory fact check.',
  },
  {
    id: 'tecFact2026',
    label: 'Tech & Mobility Audit',
    badge: 'Receipt + Travel',
    videoId: 'tecFact2026',
    url: toCanonicalYouTubeUrl('tecFact2026'),
    description: 'Verified/Nuanced EV & NPU claims plus Silk Board transit node.',
  },
];

const BUILTIN_TIMELINES: Record<string, CueTimeline> = {
  blrFood2026: {
    videoId: 'blrFood2026',
    videoUrl: toCanonicalYouTubeUrl('blrFood2026'),
    videoTitle: 'Bengaluru Heritage Breakfast, Ghee Roast & FinTech Mythbusting',
    channelName: 'Namma Trails & Kitchen',
    durationSec: 870,
    mode: 'demo',
    cacheHit: true,
    latencyMs: 3,
    generatedAt: new Date().toISOString(),
    cards: [
      {
        id: 'card-mtr',
        lens: 'travel',
        emoji: '🥞',
        title: 'MTR 1924 (Lalbagh)',
        subtitle: 'Historic Rava Idli & Filter Kaapi stop',
        startSec: 252,
        endSec: 288,
        timestampLabel: '04:12',
        confidence: 0.96,
        ocrText: 'MAVALLI TIFFIN ROOMS EST 1924',
        placeName: 'Mavalli Tiffin Rooms (MTR)',
        address: '14 Lalbagh Rd, Mavalli, Bengaluru',
        status: 'OPEN_NOW',
        rating: 4.5,
        driveMinutes: 12,
        lat: 12.9552,
        lng: 77.5855,
        stopOrder: 1,
      },
      {
        id: 'card-vidyarthi',
        lens: 'travel',
        emoji: '🧈',
        title: 'Vidyarthi Bhavan',
        subtitle: 'Crispy Masala Dosa heritage corner',
        startSec: 345,
        endSec: 378,
        timestampLabel: '05:45',
        confidence: 0.94,
        ocrText: 'VIDYARTHI BHAVAN GANDHI BAZAAR',
        placeName: 'Vidyarthi Bhavan',
        address: '32 Gandhi Bazaar Main Rd, Basavanagudi, Bengaluru',
        status: 'OPEN_NOW',
        rating: 4.6,
        driveMinutes: 9,
        lat: 12.945,
        lng: 77.5714,
        stopOrder: 2,
      },
      {
        id: 'card-closed-hype',
        lens: 'travel',
        emoji: '🚫',
        title: 'Old Indiranagar Roastery',
        subtitle: 'Flagged by Hype Filter',
        startSec: 410,
        endSec: 438,
        timestampLabel: '06:50',
        confidence: 0.84,
        placeName: 'Indiranagar Pop-Up Roastery',
        address: '100 Feet Rd, Indiranagar, Bengaluru',
        status: 'CLOSED',
        rating: 3.9,
        driveMinutes: 24,
        lat: 12.9784,
        lng: 77.6408,
        stopOrder: 3,
        hypeWarning: 'Hype Filter: Permanently closed per recent Google Places status.',
      },
      {
        id: 'card-ghee-roast',
        lens: 'kitchen',
        emoji: '🌶️',
        title: 'Ghee Roast Masala',
        subtitle: 'Kundapur-style roasted spice paste + 8m simmer',
        startSec: 465,
        endSec: 530,
        timestampLabel: '07:45',
        confidence: 0.95,
        ocrText: '8 BYADAGI CHILLIES • 3 TBSP GHEE • 8 MIN SIMMER',
        dishName: 'Kundapur Ghee Roast Masala',
        servings: 3,
        ingredients: [
          { id: 'ing-1', name: 'Byadagi Dried Chillies', quantity: '8 whole', aisle: 'Spices' },
          { id: 'ing-2', name: 'Pure Cow Ghee', quantity: '3 tbsp', aisle: 'Dairy' },
          { id: 'ing-3', name: 'Coriander Seeds', quantity: '1.5 tbsp', aisle: 'Spices' },
          { id: 'ing-4', name: 'Cumin & Fenugreek Seeds', quantity: '1 tsp + 1/4 tsp', aisle: 'Spices' },
          { id: 'ing-5', name: 'Tamarind Pulp & Jaggery', quantity: '1 tbsp each', aisle: 'Pantry' },
          { id: 'ing-6', name: 'Curry Leaves & Garlic', quantity: '12 leaves + 6 cloves', aisle: 'Produce' },
        ],
        steps: [
          'Dry-roast Byadagi chillies, coriander, cumin, and fenugreek for 90s until aromatic.',
          'Blend roasted spices with garlic, tamarind pulp, and splash of water into a silky red paste.',
          'Sizzle paste in 3 tbsp ghee with curry leaves and simmer for 8 minutes until oil separates.',
        ],
        timerSeconds: 480,
        timerLabel: 'Ghee Roast Simmer',
      },
      {
        id: 'card-rbi-claim',
        lens: 'receipt',
        emoji: '💳',
        title: 'UPI Lite Offline Limit Claim',
        subtitle: 'Creator stated: "UPI Lite supports ₹1,000 per offline tap"',
        startSec: 680,
        endSec: 715,
        timestampLabel: '11:20',
        confidence: 0.93,
        claim: 'UPI Lite supports ₹1,000 per offline transaction with a ₹5,000 wallet cap.',
        verdict: 'VERIFIED',
        summary: 'RBI raised the UPI Lite per-transaction limit from ₹500 to ₹1,000 and total wallet limit to ₹5,000.',
        sources: [
          {
            title: 'Reserve Bank of India — UPI Lite Limit Enhancement Circular',
            publisher: 'RBI / Official Data',
            url: 'https://www.rbi.org.in/',
          },
        ],
      },
    ],
  },
  ktnChef2026: {
    videoId: 'ktnChef2026',
    videoUrl: toCanonicalYouTubeUrl('ktnChef2026'),
    videoTitle: '20-Minute One-Pan Crispy Paneer & Filter Kaapi Prep',
    channelName: 'Weekday Wok Lab',
    durationSec: 620,
    mode: 'demo',
    cacheHit: true,
    latencyMs: 3,
    generatedAt: new Date().toISOString(),
    cards: [
      {
        id: 'ktn-1',
        lens: 'kitchen',
        title: 'Pepper Garlic Paneer Sear',
        subtitle: 'High-heat sear + cracked Tellicherry pepper',
        startSec: 85,
        endSec: 155,
        timestampLabel: '01:25',
        confidence: 0.95,
        dishName: 'Pepper Garlic Paneer',
        servings: 2,
        ingredients: [
          { id: 'p-1', name: 'Malai Paneer Cubes', quantity: '250 g', aisle: 'Dairy' },
          { id: 'p-2', name: 'Tellicherry Black Pepper', quantity: '1.5 tsp', aisle: 'Spices' },
          { id: 'p-3', name: 'Minced Garlic & Scallions', quantity: '5 cloves + 3 stalks', aisle: 'Produce' },
        ],
        steps: [
          'Pat paneer cubes dry and sear undisturbed for 4 minutes per side.',
          'Toss with garlic, scallions, and freshly cracked black pepper.',
        ],
        timerSeconds: 240,
        timerLabel: 'Crisp Paneer Sear',
      },
      {
        id: 'ktn-claim',
        lens: 'receipt',
        title: 'Chicory Caffeine Myth Check',
        subtitle: 'Creator stated: "Chicory doubles the caffeine kick"',
        startSec: 480,
        endSec: 515,
        timestampLabel: '08:00',
        confidence: 0.94,
        claim: 'Adding chicory root increases the total caffeine in filter coffee.',
        verdict: 'DISPUTED',
        summary: 'Roasted chicory root is naturally caffeine-free; an 80:20 blend actually has slightly less caffeine than 100% coffee.',
        sources: [
          {
            title: 'USDA FoodData Central — Chicory Root Beverage Composition',
            publisher: 'USDA',
            url: 'https://fdc.nal.usda.gov/',
          },
        ],
      },
    ],
  },
  tecFact2026: {
    videoId: 'tecFact2026',
    videoUrl: toCanonicalYouTubeUrl('tecFact2026'),
    videoTitle: '2026 EV Battery, AI Edge Chips & Bengaluru Metro Claims Checked',
    channelName: 'Signal Over Hype',
    durationSec: 740,
    mode: 'demo',
    cacheHit: true,
    latencyMs: 3,
    generatedAt: new Date().toISOString(),
    cards: [
      {
        id: 'tec-1',
        lens: 'receipt',
        title: 'LFP Fast-Charge Retention',
        subtitle: 'Claimed: 3,000+ cycles above 80% SoH',
        startSec: 110,
        endSec: 155,
        timestampLabel: '01:50',
        confidence: 0.92,
        claim: 'Modern LFP EV packs routinely exceed 3,000 charge cycles above 80% capacity.',
        verdict: 'VERIFIED',
        summary: 'Laboratory and fleet telemetry confirm prismatic LFP cells reach 3,000–4,000 cycles when thermal management stays under 45°C.',
        sources: [
          {
            title: 'Journal of The Electrochemical Society — LFP Cycle Aging Study',
            publisher: 'IOP Science',
            url: 'https://iopscience.iop.org/',
          },
        ],
      },
      {
        id: 'tec-3',
        lens: 'travel',
        title: 'Namma Metro Silk Board Hub',
        subtitle: 'Interchange station check from tech corridor tour',
        startSec: 510,
        endSec: 550,
        timestampLabel: '08:30',
        confidence: 0.9,
        placeName: 'Central Silk Board Junction',
        address: 'Outer Ring Rd & Hosur Rd, Bengaluru',
        status: 'OPEN_NOW',
        rating: 4.1,
        driveMinutes: 18,
        lat: 12.9177,
        lng: 77.6238,
        stopOrder: 1,
      },
    ],
  },
};

export function standaloneAnalyze(url: string): CueTimeline {
  const videoId = extractYouTubeVideoId(url);
  if (!videoId) {
    throw new Error('Could not recognize a valid YouTube URL or 11-character video ID.');
  }
  const preset = BUILTIN_TIMELINES[videoId];
  if (preset) {
    return { ...preset, generatedAt: new Date().toISOString() };
  }

  const canonicalUrl = toCanonicalYouTubeUrl(videoId);
  return {
    videoId,
    videoUrl: canonicalUrl,
    videoTitle: `YouTube Video (${videoId}) — Standalone Extension Demo`,
    channelName: 'Side Panel Offline Mode',
    durationSec: 420,
    mode: 'demo',
    cacheHit: false,
    latencyMs: 2,
    generatedAt: new Date().toISOString(),
    cards: [
      {
        id: `${videoId}-travel-1`,
        lens: 'travel',
        title: 'Featured Location Stop #1',
        subtitle: 'Start local CueCard API (`npm run dev`) for live Gemini + Places extraction',
        startSec: 45,
        endSec: 82,
        timestampLabel: formatTimestamp(45),
        confidence: 0.85,
        placeName: 'Cubbon Park Pavilion',
        address: 'Kasturba Rd, Bengaluru',
        status: 'OPEN_NOW',
        rating: 4.7,
        driveMinutes: 10,
        lat: 12.9764,
        lng: 77.5929,
        stopOrder: 1,
      },
      {
        id: `${videoId}-kitchen-1`,
        lens: 'kitchen',
        title: 'Quick Prep & Step Timer',
        subtitle: 'Interactive checklist & countdown timer',
        startSec: 130,
        endSec: 185,
        timestampLabel: formatTimestamp(130),
        confidence: 0.82,
        dishName: 'Spiced Citrus Cooler',
        servings: 2,
        ingredients: [
          { id: `${videoId}-ing-1`, name: 'Fresh Lime Juice', quantity: '2 tbsp', aisle: 'Produce' },
          { id: `${videoId}-ing-2`, name: 'Roasted Cumin & Black Salt', quantity: '1/2 tsp', aisle: 'Spices' },
        ],
        steps: ['Muddle lime juice with cumin and salt.', 'Top with chilled sparkling water.'],
        timerSeconds: 120,
        timerLabel: 'Chill & Steep',
      },
      {
        id: `${videoId}-receipt-1`,
        lens: 'receipt',
        title: 'Standalone Side Panel Active',
        subtitle: 'Backend API not detected on localhost:8787',
        startSec: 215,
        endSec: 248,
        timestampLabel: formatTimestamp(215),
        confidence: 0.9,
        claim: `YouTube seek sync & exports for ${videoId} run locally even without the backend server.`,
        verdict: 'NUANCED',
        summary: 'Run `npm run dev` with your GEMINI_API_KEY in `.env` to unlock live multimodal extraction for any video.',
        sources: [
          {
            title: 'YouTube Active Video',
            publisher: 'YouTube',
            url: canonicalUrl,
          },
        ],
      },
    ],
  };
}

export function standaloneDispatch(
  videoId: string,
  target: DispatchTarget,
  provider: QuickCommerceProviderType = 'zepto',
): DispatchResult {
  const timeline = BUILTIN_TIMELINES[videoId] ?? standaloneAnalyze(videoId);
  if (target === 'commerce_cart') {
    const ingredients = timeline.cards
      .filter((c) => c.lens === 'kitchen')
      .flatMap((c) => c.ingredients);
    const cart = buildQuickCommerceCart(ingredients, provider);
    return {
      target,
      summary: `Staged ${cart.items.length} item(s) for ${cart.providerName}.`,
      primaryUrl: cart.items[0]?.providerUrl,
      filename: `${timeline.videoId}-${provider}-cart.json`,
      mimeType: 'application/json',
      content: JSON.stringify(cart, null, 2),
      mcpToolCall: {
        server: 'commerce-mcp',
        tool: 'commerce.stage_cart',
        arguments: { provider, itemCount: cart.items.length },
        status: 'staged_for_mcp_bus',
      },
    };
  }
  if (target === 'maps_route') {
    const route = buildTravelRouteExport(timeline.cards.filter((c) => c.lens === 'travel'));
    return {
      target,
      summary: `Built ${route.stopCount}-stop GeoJSON route & Google Maps link.`,
      primaryUrl: route.googleMapsUrl,
      filename: `${timeline.videoId}-route.geojson`,
      mimeType: 'application/geo+json',
      content: JSON.stringify(route.geojson, null, 2),
      mcpToolCall: {
        server: 'google-maps-mcp',
        tool: 'maps.build_route',
        arguments: { videoId: timeline.videoId, stopCount: route.stopCount },
        status: 'staged_for_mcp_bus',
      },
    };
  }
  if (target === 'grocery_tasks') {
    const checklist = buildGroceryChecklistMarkdown(
      timeline,
      timeline.cards.filter((c) => c.lens === 'kitchen'),
    );
    return {
      target,
      summary: `Consolidated ${checklist.itemCount} normalized grocery items.`,
      filename: `${timeline.videoId}-grocery-checklist.md`,
      mimeType: 'text/markdown',
      content: checklist.markdown,
      mcpToolCall: {
        server: 'tasks-mcp',
        tool: 'tasks.create_checklist',
        arguments: { itemCount: checklist.itemCount },
        status: 'staged_for_mcp_bus',
      },
    };
  }
  const ics = buildTimelineIcs(timeline);
  return {
    target,
    summary: `Generated .ics schedule with ${ics.eventCount} CueCard block(s).`,
    filename: `${timeline.videoId}-schedule.ics`,
    mimeType: 'text/calendar',
    content: ics.ics,
    mcpToolCall: {
      server: 'calendar-mcp',
      tool: 'calendar.import_ics_events',
      arguments: { eventCount: ics.eventCount },
      status: 'staged_for_mcp_bus',
    },
  };
}

function cardCitation(c: CueCard) {
  return {
    cardId: c.id,
    title: c.title,
    lens: c.lens,
    timestampLabel: c.timestampLabel,
    startSec: c.startSec,
  };
}

export function standaloneAsk(videoId: string, question: string): AskResponse {
  const timeline = BUILTIN_TIMELINES[videoId] ?? standaloneAnalyze(videoId);
  const q = question.toLowerCase().trim();
  const travel = timeline.cards.filter((c) => c.lens === 'travel');
  const kitchen = timeline.cards.filter((c) => c.lens === 'kitchen');
  const receipt = timeline.cards.filter((c) => c.lens === 'receipt');

  if (/\b(open|closed|hype|visit|place|cafe|restaurant|route|stop|map|drive)\b/.test(q) && travel.length > 0) {
    const openStops = travel.filter((c) => c.status === 'OPEN_NOW');
    const closedStops = travel.filter((c) => c.status === 'CLOSED');
    const parts: string[] = [];
    if (openStops.length > 0) {
      parts.push(`Open stops: ${openStops.map((s) => `${s.placeName} (@ ${s.timestampLabel})`).join(', ')}.`);
    }
    if (closedStops.length > 0) {
      parts.push(`Closed (Hype Filter): ${closedStops.map((s) => s.placeName).join(', ')}.`);
    }
    return { answer: parts.join(' '), mode: 'demo', citations: travel.map(cardCitation) };
  }

  if (/\b(cook|recipe|ingredient|grocery|kitchen|dish|timer|serving|prep|masala)\b/.test(q) && kitchen.length > 0) {
    const text = kitchen
      .map((k) => `${k.dishName} (${k.servings} servings): ${k.ingredients.map((i) => `${i.name} (${i.quantity})`).join(', ')}.`)
      .join(' ');
    return { answer: text, mode: 'demo', citations: kitchen.map(cardCitation) };
  }

  if (/\b(claim|fact|verify|verified|disputed|nuanced|receipt|true|false|source|rbi)\b/.test(q) && receipt.length > 0) {
    const text = receipt.map((r) => `[${r.verdict}] ${r.title}: ${r.summary}`).join(' ');
    return { answer: text, mode: 'demo', citations: receipt.map(cardCitation) };
  }

  return {
    answer: `"${timeline.videoTitle}" has ${travel.length} Travel, ${kitchen.length} Kitchen, and ${receipt.length} Fact-Check Receipt card(s). Tap any timestamp chip to jump directly to that moment.`,
    mode: 'demo',
    citations: timeline.cards.slice(0, 3).map(cardCitation),
  };
}
