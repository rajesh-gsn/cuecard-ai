import {
  type CueCard,
  type CueTimeline,
  formatTimestamp,
  toCanonicalYouTubeUrl,
} from '@cuecard/shared';

export interface DemoPresetSummary {
  id: string;
  label: string;
  badge: string;
  videoId: string;
  url: string;
  description: string;
}

const PRESET_TIMELINES: Record<string, Omit<CueTimeline, 'cacheHit' | 'latencyMs' | 'generatedAt'>> = {
  // Curated Bengaluru multi-lens demo (mirrors the Gemini4 CueCard AI pitch deck)
  blrFood2026: {
    videoId: 'blrFood2026',
    videoUrl: toCanonicalYouTubeUrl('blrFood2026'),
    videoTitle: 'Bengaluru Heritage Breakfast, Ghee Roast & FinTech Mythbusting',
    channelName: 'Namma Trails & Kitchen',
    durationSec: 870,
    mode: 'demo',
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
        ocrText: 'UPI LITE PER TXN LIMIT',
        claim: 'UPI Lite supports ₹1,000 per offline transaction with a ₹5,000 wallet cap.',
        verdict: 'VERIFIED',
        summary: 'RBI raised the UPI Lite per-transaction limit from ₹500 to ₹1,000 and total wallet limit to ₹5,000.',
        sources: [
          {
            title: 'Reserve Bank of India — UPI Lite Limit Enhancement Circular',
            publisher: 'RBI / Official Data',
            url: 'https://www.rbi.org.in/',
          },
          {
            title: 'NPCI — UPI Lite Product Guidelines',
            publisher: 'NPCI',
            url: 'https://www.npci.org.in/',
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
    cards: [
      {
        id: 'ktn-1',
        lens: 'kitchen',
        emoji: '🧀',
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
          { id: 'p-4', name: 'Cold-Pressed Sesame Oil', quantity: '2 tbsp', aisle: 'Pantry' },
        ],
        steps: [
          'Pat paneer cubes dry and toss lightly in cornstarch and salt.',
          'Sear undisturbed for 4 minutes per side until golden crust forms.',
          'Toss with garlic, scallions, and freshly cracked black pepper.',
        ],
        timerSeconds: 240,
        timerLabel: 'Crisp Paneer Sear',
      },
      {
        id: 'ktn-2',
        lens: 'kitchen',
        emoji: '☕',
        title: 'Brass Davara Decoction Bloom',
        subtitle: 'Slow drip coffee extraction',
        startSec: 330,
        endSec: 400,
        timestampLabel: '05:30',
        confidence: 0.91,
        dishName: 'South Indian Filter Kaapi',
        servings: 2,
        ingredients: [
          { id: 'c-1', name: '80:20 Coffee-Chicory Blend', quantity: '3 tbsp', aisle: 'Beverages' },
          { id: 'c-2', name: 'Whole Milk', quantity: '200 ml', aisle: 'Dairy' },
        ],
        steps: [
          'Tamp grounds gently in the upper chamber and pour boiling water.',
          'Cover and steep decoction for 10 minutes before frothing with hot milk.',
        ],
        timerSeconds: 600,
        timerLabel: 'Decoction Drip',
      },
      {
        id: 'ktn-claim',
        lens: 'receipt',
        emoji: '🔬',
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
    cards: [
      {
        id: 'tec-1',
        lens: 'receipt',
        emoji: '🔋',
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
        id: 'tec-2',
        lens: 'receipt',
        emoji: '🧠',
        title: 'On-Device NPU Latency Claim',
        subtitle: 'Claimed: Zero cloud tokens needed for 7B models',
        startSec: 295,
        endSec: 340,
        timestampLabel: '04:55',
        confidence: 0.89,
        claim: 'Flagship mobile NPUs run 7B quantized models with zero thermal throttling over 30 mins.',
        verdict: 'NUANCED',
        summary: 'Int4 quantized 3B–7B models hit 20–35 tok/s in short bursts, though sustained 30-minute sessions still experience 15–25% thermal throttling.',
        sources: [
          {
            title: 'MLCommons Mobile Inference Benchmarks',
            publisher: 'MLCommons',
            url: 'https://mlcommons.org/',
          },
        ],
      },
      {
        id: 'tec-3',
        lens: 'travel',
        emoji: '🚇',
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

export function isDemoPresetVideoId(videoId: string): boolean {
  return Object.prototype.hasOwnProperty.call(PRESET_TIMELINES, videoId);
}

export const DEMO_PRESETS: DemoPresetSummary[] = [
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

async function tryFetchYouTubeOEmbed(videoUrl: string): Promise<{ title: string; author_name: string } | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(videoUrl)}&format=json`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: string; author_name?: string };
    if (data.title) {
      return {
        title: data.title,
        author_name: data.author_name ?? 'YouTube Creator',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function runDemoExtractor(videoId: string): Promise<CueTimeline> {
  const started = performance.now();
  const preset = PRESET_TIMELINES[videoId];

  if (preset) {
    return {
      ...preset,
      cacheHit: false,
      latencyMs: Math.max(1, Math.round(performance.now() - started)),
      generatedAt: new Date().toISOString(),
    };
  }

  const canonicalUrl = toCanonicalYouTubeUrl(videoId);
  const oembed = await tryFetchYouTubeOEmbed(canonicalUrl);
  const videoTitle = oembed?.title ?? `YouTube Clip (${videoId}) — Demo Analysis`;
  const channelName = oembed?.author_name ?? 'Demo Mode Synthesis';

  // Deterministic multi-lens cards for any pasted YouTube URL while running without API keys
  const cards: CueCard[] = [
    {
      id: `${videoId}-travel-1`,
      lens: 'travel',
      title: 'Featured Location Stop #1',
      subtitle: 'Demo synthesis — add GEMINI_API_KEY + GOOGLE_MAPS_API_KEY for live extraction',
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
      subtitle: `Extracted scene from "${videoTitle}"`,
      startSec: 130,
      endSec: 185,
      timestampLabel: formatTimestamp(130),
      confidence: 0.82,
      dishName: 'Spiced Citrus Cooler',
      servings: 2,
      ingredients: [
        { id: `${videoId}-ing-1`, name: 'Fresh Lime Juice', quantity: '2 tbsp', aisle: 'Produce' },
        { id: `${videoId}-ing-2`, name: 'Roasted Cumin & Black Salt', quantity: '1/2 tsp', aisle: 'Spices' },
        { id: `${videoId}-ing-3`, name: 'Sparkling Water', quantity: '350 ml', aisle: 'Beverages' },
      ],
      steps: [
        'Muddle lime juice with roasted cumin and black salt over ice.',
        'Top with chilled sparkling water and steep for 2 minutes.',
      ],
      timerSeconds: 120,
      timerLabel: 'Chill & Steep',
    },
    {
      id: `${videoId}-receipt-1`,
      lens: 'receipt',
      title: 'Demo Mode Verification Gate',
      subtitle: 'Zero-key sandbox preview active',
      startSec: 215,
      endSec: 248,
      timestampLabel: formatTimestamp(215),
      confidence: 0.9,
      claim: `Live multimodal extraction for ${videoId} activates automatically when GEMINI_API_KEY is configured.`,
      verdict: 'NUANCED',
      summary: 'Currently running in zero-key Demo Mode so you can test YouTube player sync, timers, GeoJSON routes, and MCP exports immediately.',
      sources: [
        {
          title: 'CueCard AI Architecture — Demo/Live Provider Adapter',
          publisher: 'CueCard Local Runtime',
          url: canonicalUrl,
        },
      ],
    },
  ];

  return {
    videoId,
    videoUrl: canonicalUrl,
    videoTitle,
    channelName,
    durationSec: 420,
    mode: 'demo',
    cacheHit: false,
    latencyMs: Math.max(1, Math.round(performance.now() - started)),
    generatedAt: new Date().toISOString(),
    cards,
  };
}
