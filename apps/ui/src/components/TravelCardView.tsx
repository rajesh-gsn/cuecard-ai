import { buildTravelConvertibleActions, type TravelCard } from '@cuecard/shared';
import { AlertTriangle, Car, ExternalLink, MapPin, Navigation, RotateCw, Star, Utensils } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FlippableCueCard } from './FlippableCueCard.js';

interface TravelCardViewProps {
  card: TravelCard;
  isActive: boolean;
  onJump: (sec: number) => void;
}

export function TravelCardView({ card, isActive, onJump }: TravelCardViewProps) {
  const [flipped, setFlipped] = useState(false);

  const emoji = card.emoji ?? (card.status === 'CLOSED' ? '🚫' : '📍');
  const actions = useMemo(() => buildTravelConvertibleActions(card), [card]);

  const statusStyles =
    card.status === 'OPEN_NOW'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : card.status === 'CLOSED'
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

  const statusLabel =
    card.status === 'OPEN_NOW' ? 'Open Now' : card.status === 'CLOSED' ? 'Closed' : 'Unverified';

  const borderClass = isActive
    ? 'border-emerald-400 bg-emerald-950/30 shadow-[0_0_0_1px_rgba(52,211,153,0.4)]'
    : 'border-emerald-500/35 bg-slate-900/90 hover:border-emerald-400/65';

  const front = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onJump(card.startSec)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-emerald-300 uppercase hover:text-emerald-200"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>TRAVEL • {card.timestampLabel}</span>
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px]">
              #{card.stopOrder}
            </span>
          </button>

          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusStyles}`}>
            {statusLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="mt-2.5 flex w-full items-start gap-2.5 text-left"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xl"
            aria-hidden="true"
          >
            {emoji}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-slate-100">{card.placeName}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
              {typeof card.rating === 'number' && (
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {card.rating.toFixed(1)}
                </span>
              )}
              {typeof card.driveMinutes === 'number' && (
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Navigation className="h-3 w-3 text-emerald-400" />
                  {card.driveMinutes} min drive
                </span>
              )}
            </div>
          </div>
        </button>

        {card.hypeWarning && (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-950/35 px-2 py-1 text-[11px] text-rose-200">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span className="truncate">{card.hypeWarning}</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={() => onJump(card.startSec)}
          className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/25"
        >
          ▶ Jump {card.timestampLabel}
        </button>

        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-emerald-400/60 hover:text-emerald-200"
        >
          <span>Ride / Dine / Map</span>
          <RotateCw className="h-3 w-3" />
        </button>
      </div>
    </div>
  );

  const back = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
            <span>{emoji}</span>
            <span>Convertible Actions • #{card.stopOrder}</span>
          </span>

          <button
            type="button"
            onClick={() => setFlipped(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-emerald-400/60"
          >
            <RotateCw className="h-3 w-3" />
            Front
          </button>
        </div>

        <h3 className="mt-2 text-sm font-semibold text-slate-100">{card.placeName}</h3>
        {card.address && (
          <p className="mt-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs text-slate-300">
            📍 {card.address}
          </p>
        )}

        {/* Convertible Ride / Dineout / Maps Actions */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5">
          {actions.map((act) => {
            const Icon =
              act.id === 'uber_ride' ? Car : act.id === 'swiggy_dineout' ? Utensils : MapPin;
            if (act.blockedByHypeFilter) {
              return (
                <span
                  key={act.id}
                  title="Blocked by Hype Filter — venue is closed"
                  className="inline-flex cursor-not-allowed items-center justify-center gap-1 rounded-lg border border-rose-500/25 bg-rose-950/30 px-2 py-1.5 text-[10px] font-medium text-rose-300/70 line-through"
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{act.label}</span>
                </span>
              );
            }
            return (
              <a
                key={act.id}
                href={act.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-1.5 text-[10px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="truncate">{act.label}</span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
              </a>
            );
          })}
        </div>

        {card.ocrText && (
          <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 font-mono text-[10px] text-slate-300">
            OCR Signboard: {card.ocrText}
          </div>
        )}

        {card.hypeWarning && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-950/35 px-2.5 py-2 text-[11px] text-rose-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
            <span>{card.hypeWarning}</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={() => onJump(card.startSec)}
          className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
        >
          ▶ Jump {card.timestampLabel}
        </button>

        <button
          type="button"
          onClick={() => setFlipped(false)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-emerald-400/60"
        >
          Done
        </button>
      </div>
    </div>
  );

  return <FlippableCueCard flipped={flipped} borderClass={borderClass} front={front} back={back} />;
}
