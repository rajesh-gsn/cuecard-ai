import type { GroceryIngredient, TravelCard } from './schemas.js';

export type QuickCommerceProvider = 'zepto' | 'blinkit' | 'swiggy_instamart';

export interface ProviderMeta {
  id: QuickCommerceProvider;
  name: string;
  badgeColor: string;
  searchUrl: (query: string) => string;
}

export const QUICK_COMMERCE_PROVIDERS: Record<QuickCommerceProvider, ProviderMeta> = {
  zepto: {
    id: 'zepto',
    name: 'Zepto',
    badgeColor: '#a855f7',
    searchUrl: (q) => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}`,
  },
  blinkit: {
    id: 'blinkit',
    name: 'Blinkit',
    badgeColor: '#eab308',
    searchUrl: (q) => `https://blinkit.com/s/?q=${encodeURIComponent(q)}`,
  },
  swiggy_instamart: {
    id: 'swiggy_instamart',
    name: 'Swiggy Instamart',
    badgeColor: '#f97316',
    searchUrl: (q) =>
      `https://www.swiggy.com/instamart/search?custom_back=true&query=${encodeURIComponent(q)}`,
  },
};

export interface StagedCartItem {
  id: string;
  name: string;
  quantity: string;
  aisle: string;
  searchQuery: string;
  providerUrl: string;
}

/**
 * Converts normalized Kitchen ingredients into provider-ready quick-commerce search/cart actions.
 */
export function buildQuickCommerceCart(
  ingredients: GroceryIngredient[],
  provider: QuickCommerceProvider,
): {
  provider: QuickCommerceProvider;
  providerName: string;
  items: StagedCartItem[];
} {
  const meta = QUICK_COMMERCE_PROVIDERS[provider];
  const items: StagedCartItem[] = ingredients.map((ing) => {
    const searchQuery = `${ing.name}`.trim();
    return {
      id: ing.id,
      name: ing.name,
      quantity: ing.quantity,
      aisle: ing.aisle,
      searchQuery,
      providerUrl: meta.searchUrl(searchQuery),
    };
  });

  return {
    provider,
    providerName: meta.name,
    items,
  };
}

export interface TravelActionLink {
  id: 'google_maps' | 'uber_ride' | 'swiggy_dineout';
  label: string;
  url: string;
  blockedByHypeFilter: boolean;
}

/**
 * Converts a verified Travel Cue Card into ride, map, and dining convertible actions.
 * Blocks ride/booking actions when the Hype Filter flags the venue as CLOSED.
 */
export function buildTravelConvertibleActions(card: TravelCard): TravelActionLink[] {
  const blocked = card.status === 'CLOSED';
  const query = `${card.placeName} ${card.address ?? ''}`.trim();

  return [
    {
      id: 'google_maps',
      label: 'Maps',
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${card.lat},${card.lng}`)}`,
      blockedByHypeFilter: false,
    },
    {
      id: 'uber_ride',
      label: 'Uber Ride',
      url: `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${card.lat}&dropoff[longitude]=${card.lng}&dropoff[nickname]=${encodeURIComponent(card.placeName)}`,
      blockedByHypeFilter: blocked,
    },
    {
      id: 'swiggy_dineout',
      label: 'Swiggy Dineout',
      url: `https://www.swiggy.com/search?query=${encodeURIComponent(query)}`,
      blockedByHypeFilter: blocked,
    },
  ];
}
