import {
  buildGroceryChecklistMarkdown,
  buildQuickCommerceCart,
  buildTimelineIcs,
  buildTravelRouteExport,
  type CueTimeline,
  type DispatchRequest,
  type DispatchResult,
} from '@cuecard/shared';

/**
 * Hybrid Dispatch: combines deterministic internal builders (GeoJSON, Markdown, ICS)
 * with structured MCP Tool Call envelopes for external Calendar, Maps & Task servers.
 */
export function dispatchTimelineAction(timeline: CueTimeline, req: DispatchRequest): DispatchResult {
  const selectedIds = req.cardIds && req.cardIds.length > 0 ? new Set(req.cardIds) : null;
  const scopedCards = selectedIds
    ? timeline.cards.filter((c) => selectedIds.has(c.id))
    : timeline.cards;

  if (req.target === 'maps_route') {
    const travelCards = scopedCards.filter((c) => c.lens === 'travel');
    const route = buildTravelRouteExport(travelCards);

    return {
      target: 'maps_route',
      summary:
        route.stopCount > 0
          ? `Built verified ${route.stopCount}-stop GeoJSON route & Google Maps link.`
          : 'No travel stops found in this timeline.',
      primaryUrl: route.googleMapsUrl,
      filename: `${timeline.videoId}-route.geojson`,
      mimeType: 'application/geo+json',
      content: JSON.stringify(route.geojson, null, 2),
      mcpToolCall: {
        server: 'google-maps-mcp',
        tool: 'maps.build_route',
        arguments: {
          videoId: timeline.videoId,
          stopCount: route.stopCount,
          googleMapsUrl: route.googleMapsUrl,
        },
        status: 'executed',
      },
    };
  }

  if (req.target === 'grocery_tasks') {
    const kitchenCards = scopedCards.filter((c) => c.lens === 'kitchen');
    const checklist = buildGroceryChecklistMarkdown(timeline, kitchenCards);

    return {
      target: 'grocery_tasks',
      summary:
        checklist.itemCount > 0
          ? `Consolidated ${checklist.itemCount} normalized grocery items & action steps.`
          : 'No kitchen ingredients found; generated video action summary.',
      filename: `${timeline.videoId}-grocery-checklist.md`,
      mimeType: 'text/markdown',
      content: checklist.markdown,
      mcpToolCall: {
        server: 'tasks-mcp',
        tool: 'tasks.create_checklist',
        arguments: {
          title: `Grocery Prep — ${timeline.videoTitle}`,
          itemCount: checklist.itemCount,
        },
        status: 'executed',
      },
    };
  }

  if (req.target === 'commerce_cart') {
    const provider = req.provider ?? 'zepto';
    const ingredients = scopedCards
      .filter((c) => c.lens === 'kitchen')
      .flatMap((c) => c.ingredients);
    const cart = buildQuickCommerceCart(ingredients, provider);

    return {
      target: 'commerce_cart',
      summary:
        cart.items.length > 0
          ? `Staged ${cart.items.length} item(s) for ${cart.providerName} quick-commerce cart.`
          : 'No kitchen ingredients found to stage.',
      primaryUrl: cart.items[0]?.providerUrl,
      filename: `${timeline.videoId}-${provider}-cart.json`,
      mimeType: 'application/json',
      content: JSON.stringify(cart, null, 2),
      mcpToolCall: {
        server: 'commerce-mcp',
        tool: 'commerce.stage_cart',
        arguments: {
          provider,
          itemCount: cart.items.length,
        },
        status: 'executed',
      },
    };
  }

  const icsResult = buildTimelineIcs({ ...timeline, cards: scopedCards }, req.startTimeIso);
  return {
    target: 'calendar_ics',
    summary: `Generated .ics calendar schedule with ${icsResult.eventCount} CueCard block(s).`,
    filename: `${timeline.videoId}-schedule.ics`,
    mimeType: 'text/calendar',
    content: icsResult.ics,
    mcpToolCall: {
      server: 'calendar-mcp',
      tool: 'calendar.import_ics_events',
      arguments: {
        videoId: timeline.videoId,
        eventCount: icsResult.eventCount,
        startTimeIso: req.startTimeIso ?? 'next_day_09_00',
      },
      status: 'executed',
    },
  };
}
