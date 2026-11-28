import type { CueTimeline, KitchenCard, TravelCard } from './schemas.js';

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    geometry:
      | { type: 'Point'; coordinates: [number, number] }
      | { type: 'LineString'; coordinates: Array<[number, number]> };
    properties: Record<string, unknown>;
  }>;
}

/**
 * Builds an RFC 7946 GeoJSON FeatureCollection (ordered stops + LineString route)
 * and a multi-stop Google Maps directions URL from Travel cards.
 */
export function buildTravelRouteExport(cards: TravelCard[]): {
  geojson: GeoJsonFeatureCollection;
  googleMapsUrl: string;
  stopCount: number;
} {
  const ordered = [...cards].sort((a, b) => a.stopOrder - b.stopOrder);
  const features: GeoJsonFeatureCollection['features'] = ordered.map((card) => ({
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [card.lng, card.lat],
    },
    properties: {
      id: card.id,
      stopOrder: card.stopOrder,
      name: card.placeName,
      status: card.status,
      rating: card.rating ?? null,
      driveMinutes: card.driveMinutes ?? null,
      timestamp: card.timestampLabel,
    },
  }));

  if (ordered.length >= 2) {
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: ordered.map((c) => [c.lng, c.lat]),
      },
      properties: {
        name: 'CueCard Verified Route',
        stops: ordered.length,
      },
    });
  }

  const waypoints = ordered.map((c) => `${c.lat},${c.lng}`);
  let googleMapsUrl = 'https://www.google.com/maps';
  if (waypoints.length === 1) {
    googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(waypoints[0])}`;
  } else if (waypoints.length >= 2) {
    const origin = waypoints[0];
    const destination = waypoints[waypoints.length - 1];
    const middle = waypoints.slice(1, -1);
    const params = new URLSearchParams({
      api: '1',
      origin,
      destination,
      travelmode: 'driving',
    });
    if (middle.length > 0) {
      params.set('waypoints', middle.join('|'));
    }
    googleMapsUrl = `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  return {
    geojson: { type: 'FeatureCollection', features },
    googleMapsUrl,
    stopCount: ordered.length,
  };
}

/**
 * Consolidates Kitchen ingredients & steps into a deduplicated Markdown checklist.
 */
export function buildGroceryChecklistMarkdown(timeline: CueTimeline, kitchenCards: KitchenCard[]): {
  markdown: string;
  itemCount: number;
} {
  const seen = new Map<string, { name: string; quantity: string; aisle: string }>();
  for (const card of kitchenCards) {
    for (const ing of card.ingredients) {
      const key = ing.name.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, { name: ing.name, quantity: ing.quantity, aisle: ing.aisle });
      }
    }
  }

  const lines: string[] = [
    `# CueCard Kitchen Prep — ${timeline.videoTitle}`,
    `Source: ${timeline.videoUrl}`,
    '',
    '## Grocery Checklist',
  ];

  for (const item of seen.values()) {
    lines.push(`- [ ] ${item.name} (${item.quantity}) — _${item.aisle}_`);
  }

  if (kitchenCards.length > 0) {
    lines.push('', '## Action Steps');
    for (const card of kitchenCards) {
      const timerBadge = card.timerSeconds ? ` [${Math.round(card.timerSeconds / 60)}m timer]` : '';
      lines.push(`- [ ] **[${card.timestampLabel}] ${card.dishName}**${timerBadge}`);
      for (const step of card.steps) {
        lines.push(`  - ${step}`);
      }
    }
  }

  return {
    markdown: lines.join('\n'),
    itemCount: seen.size,
  };
}

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

/**
 * Generates an RFC 5545 .ics calendar file from verified Travel stops or Kitchen sessions.
 */
export function buildTimelineIcs(timeline: CueTimeline, startIso?: string): {
  ics: string;
  eventCount: number;
} {
  const baseStart = startIso ? new Date(startIso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const validStart = Number.isNaN(baseStart.getTime()) ? new Date() : baseStart;
  validStart.setMinutes(0, 0, 0);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CueCard AI//Video-to-Action Engine//EN',
    'CALSCALE:GREGORIAN',
  ];

  let cursorMs = validStart.getTime();
  let eventCount = 0;

  for (const card of timeline.cards) {
    if (card.lens === 'receipt') continue;
    const durationMs = card.lens === 'travel' ? 45 * 60 * 1000 : Math.max(20 * 60 * 1000, (card.timerSeconds ?? 900) * 1000);
    const dtStart = new Date(cursorMs);
    const dtEnd = new Date(cursorMs + durationMs);
    const summary = card.lens === 'travel' ? `${card.placeName} (${card.status.replace('_', ' ')})` : `Cook: ${card.dishName}`;
    const location = card.lens === 'travel' ? card.address ?? `${card.lat},${card.lng}` : 'Kitchen';
    const description =
      card.lens === 'travel'
        ? `CueCard Travel Stop #${card.stopOrder} at [${card.timestampLabel}] from ${timeline.videoUrl}`
        : `Ingredients: ${card.ingredients.map((i) => `${i.name} (${i.quantity})`).join(', ')} | Video: ${timeline.videoUrl}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${timeline.videoId}-${card.id}@cuecard.ai`,
      `DTSTAMP:${toIcsUtc(new Date())}`,
      `DTSTART:${toIcsUtc(dtStart)}`,
      `DTEND:${toIcsUtc(dtEnd)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `LOCATION:${escapeIcsText(location)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      'END:VEVENT'
    );

    cursorMs += durationMs + (card.lens === 'travel' ? (card.driveMinutes ?? 15) * 60 * 1000 : 10 * 60 * 1000);
    eventCount += 1;
  }

  lines.push('END:VCALENDAR');
  return {
    ics: lines.join('\r\n'),
    eventCount,
  };
}
