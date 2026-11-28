import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CueTimelineSchema,
  buildGroceryChecklistMarkdown,
  buildQuickCommerceCart,
  buildTimelineIcs,
  buildTravelConvertibleActions,
  buildTravelRouteExport,
  extractYouTubeVideoId,
  formatTimestamp,
} from './index.js';

test('extractYouTubeVideoId parses watch, shorts, and youtu.be URLs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/aqz-KE-bpKQ?t=42'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/shorts/aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://example.com/not-youtube'), null);
});

test('formatTimestamp formats MM:SS and H:MM:SS', () => {
  assert.equal(formatTimestamp(252), '04:12');
  assert.equal(formatTimestamp(3665), '1:01:05');
});

test('export builders produce valid GeoJSON, Markdown, and ICS outputs', () => {
  const timeline = CueTimelineSchema.parse({
    videoId: 'aqz-KE-bpKQ',
    videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    videoTitle: 'Bengaluru Test Trail',
    channelName: 'Test Channel',
    durationSec: 600,
    mode: 'demo',
    cacheHit: false,
    latencyMs: 12,
    generatedAt: '2026-11-27T05:00:00.000Z',
    cards: [
      {
        id: 't1',
        lens: 'travel',
        title: 'MTR 1924',
        startSec: 252,
        endSec: 285,
        timestampLabel: '04:12',
        confidence: 0.95,
        placeName: 'Mavalli Tiffin Rooms (MTR)',
        address: 'Lalbagh Road, Bengaluru',
        status: 'OPEN_NOW',
        rating: 4.5,
        driveMinutes: 12,
        lat: 12.9552,
        lng: 77.5855,
        stopOrder: 1,
      },
      {
        id: 't2',
        lens: 'travel',
        title: 'Vidyarthi Bhavan',
        startSec: 340,
        endSec: 375,
        timestampLabel: '05:40',
        confidence: 0.91,
        placeName: 'Vidyarthi Bhavan',
        address: 'Gandhi Bazaar, Bengaluru',
        status: 'OPEN_NOW',
        rating: 4.6,
        driveMinutes: 14,
        lat: 12.945,
        lng: 77.5714,
        stopOrder: 2,
      },
      {
        id: 'k1',
        lens: 'kitchen',
        title: 'Ghee Roast Masala',
        startSec: 465,
        endSec: 520,
        timestampLabel: '07:45',
        confidence: 0.92,
        dishName: 'Ghee Roast Masala',
        servings: 2,
        ingredients: [
          { id: 'i1', name: 'Byadagi Chillies', quantity: '8 whole', aisle: 'Spices' },
          { id: 'i2', name: 'Pure Cow Ghee', quantity: '3 tbsp', aisle: 'Dairy' },
        ],
        steps: ['Dry roast spices', 'Grind with tamarind'],
        timerSeconds: 480,
        timerLabel: 'Roast & Simmer',
      },
    ],
  });

  const route = buildTravelRouteExport(timeline.cards.filter((c) => c.lens === 'travel'));
  assert.equal(route.stopCount, 2);
  assert.equal(route.geojson.features.length, 3);
  assert.match(route.googleMapsUrl, /google\.com\/maps\/dir/);

  const md = buildGroceryChecklistMarkdown(
    timeline,
    timeline.cards.filter((c) => c.lens === 'kitchen'),
  );
  assert.equal(md.itemCount, 2);
  assert.match(md.markdown, /Byadagi Chillies/);

  const ics = buildTimelineIcs(timeline, '2026-11-28T09:00:00.000Z');
  assert.equal(ics.eventCount, 3);
  assert.match(ics.ics, /BEGIN:VCALENDAR/);
  assert.match(ics.ics, /END:VCALENDAR/);

  const cart = buildQuickCommerceCart(
    timeline.cards.filter((c) => c.lens === 'kitchen').flatMap((c) => c.ingredients),
    'zepto',
  );
  assert.equal(cart.providerName, 'Zepto');
  assert.equal(cart.items.length, 2);
  assert.match(cart.items[0].providerUrl, /zeptonow\.com\/search/);

  const travelActions = buildTravelConvertibleActions({
    ...timeline.cards.find((c) => c.lens === 'travel')!,
    status: 'CLOSED',
  });
  assert.equal(travelActions.find((a) => a.id === 'uber_ride')?.blockedByHypeFilter, true);
  assert.equal(travelActions.find((a) => a.id === 'google_maps')?.blockedByHypeFilter, false);
});
