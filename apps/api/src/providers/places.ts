import type { CueCard, TravelCard } from '@cuecard/shared';
import type { AppConfig } from '../config.js';

interface PlacesSearchResponse {
  places?: Array<{
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
    rating?: number;
    businessStatus?: string;
    currentOpeningHours?: { openNow?: boolean };
  }>;
}

/**
 * Reality-Check Gate for Travel cards: verifies venue status, coordinates,
 * and flags permanently closed or unverified hype stops via Google Places API.
 */
export async function verifyTravelCards(cards: CueCard[], config: AppConfig): Promise<CueCard[]> {
  if (!config.hasMapsKey) {
    return cards;
  }

  const enriched: CueCard[] = [];
  for (const card of cards) {
    if (card.lens !== 'travel') {
      enriched.push(card);
      continue;
    }

    try {
      const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': config.googleMapsApiKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.businessStatus,places.currentOpeningHours',
        },
        body: JSON.stringify({
          textQuery: `${card.placeName} ${card.address ?? ''}`.trim(),
          maxResultCount: 1,
        }),
      });

      if (!res.ok) {
        enriched.push(card);
        continue;
      }

      const data = (await res.json()) as PlacesSearchResponse;
      const top = data.places?.[0];
      if (!top) {
        enriched.push({
          ...card,
          status: 'UNVERIFIED',
          hypeWarning: 'Hype Filter: Venue could not be verified on Google Places.',
        });
        continue;
      }

      const isClosed =
        top.businessStatus === 'CLOSED_PERMANENTLY' ||
        top.businessStatus === 'CLOSED_TEMPORARILY' ||
        top.currentOpeningHours?.openNow === false;

      const updated: TravelCard = {
        ...card,
        mapsPlaceId: top.id ?? card.mapsPlaceId,
        address: top.formattedAddress ?? card.address,
        rating: top.rating ?? card.rating,
        lat: top.location?.latitude ?? card.lat,
        lng: top.location?.longitude ?? card.lng,
        status:
          top.businessStatus === 'CLOSED_PERMANENTLY'
            ? 'CLOSED'
            : top.currentOpeningHours?.openNow === true
              ? 'OPEN_NOW'
              : isClosed
                ? 'CLOSED'
                : 'UNVERIFIED',
        hypeWarning:
          top.businessStatus === 'CLOSED_PERMANENTLY'
            ? 'Hype Filter: Marked permanently closed on Google Places.'
            : card.hypeWarning,
      };
      enriched.push(updated);
    } catch {
      enriched.push(card);
    }
  }

  return enriched;
}
