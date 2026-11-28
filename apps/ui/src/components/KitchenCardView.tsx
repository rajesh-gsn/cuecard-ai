import {
  QUICK_COMMERCE_PROVIDERS,
  buildQuickCommerceCart,
  type KitchenCard,
  type QuickCommerceProvider,
} from '@cuecard/shared';
import { Check, ChefHat, Copy, ExternalLink, RotateCcw, RotateCw, ShoppingBag, Timer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FlippableCueCard } from './FlippableCueCard.js';

interface KitchenCardViewProps {
  card: KitchenCard;
  isActive: boolean;
  onJump: (sec: number) => void;
}

const PROVIDER_ORDER: QuickCommerceProvider[] = ['zepto', 'blinkit', 'swiggy_instamart'];

const PROVIDER_PILL_STYLE: Record<QuickCommerceProvider, string> = {
  zepto: 'border-purple-500/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25',
  blinkit: 'border-yellow-500/40 bg-yellow-500/15 text-yellow-200 hover:bg-yellow-500/25',
  swiggy_instamart: 'border-orange-500/40 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25',
};

function formatCountdown(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function KitchenCardView({ card, isActive, onJump }: KitchenCardViewProps) {
  const [flipped, setFlipped] = useState(false);
  const [provider, setProvider] = useState<QuickCommerceProvider>('zepto');
  const [backTab, setBackTab] = useState<'cart' | 'steps'>('cart');
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [copiedBasket, setCopiedBasket] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(card.timerSeconds ?? 0);
  const [timerRunning, setTimerRunning] = useState(false);

  const emoji = card.emoji ?? '🍳';

  useEffect(() => {
    setRemainingSec(card.timerSeconds ?? 0);
    setTimerRunning(false);
  }, [card.id, card.timerSeconds]);

  useEffect(() => {
    if (!timerRunning || remainingSec <= 0) {
      if (remainingSec <= 0 && timerRunning) {
        setTimerRunning(false);
      }
      return;
    }
    const id = window.setInterval(() => {
      setRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, remainingSec]);

  const stagedCart = useMemo(
    () => buildQuickCommerceCart(card.ingredients, provider),
    [card.ingredients, provider],
  );

  const stagedCount = card.ingredients.filter((ing) => addedIds[ing.id]).length;

  const openProviderAndFlip = (targetProvider: QuickCommerceProvider) => {
    setProvider(targetProvider);
    setBackTab('cart');
    setFlipped(true);
  };

  const handleCopyBasket = async () => {
    const lines = card.ingredients.map((i) => `• ${i.name} — ${i.quantity}`);
    await navigator.clipboard.writeText(
      `${card.dishName} (${QUICK_COMMERCE_PROVIDERS[provider].name} Basket):\n${lines.join('\n')}`,
    );
    setCopiedBasket(true);
    setTimeout(() => setCopiedBasket(false), 1800);
  };

  const borderClass = isActive
    ? 'border-amber-400 bg-amber-950/30 shadow-[0_0_0_1px_rgba(251,191,36,0.4)]'
    : 'border-amber-500/35 bg-slate-900/90 hover:border-amber-400/65';

  const timerChip =
    typeof card.timerSeconds === 'number' && card.timerSeconds > 0 ? (
      <div className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px]">
        <button
          type="button"
          onClick={() => setTimerRunning((r) => !r)}
          className={`inline-flex items-center gap-1 font-mono font-semibold ${
            remainingSec === 0
              ? 'text-emerald-300'
              : timerRunning
                ? 'text-amber-300'
                : 'text-slate-200'
          }`}
        >
          <Timer className="h-3.5 w-3.5" />
          {remainingSec === 0 ? 'Done!' : formatCountdown(remainingSec)}
        </button>
        <button
          type="button"
          aria-label="Reset timer"
          onClick={() => {
            setTimerRunning(false);
            setRemainingSec(card.timerSeconds ?? 0);
          }}
          className="ml-1 text-slate-400 hover:text-slate-200"
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>
    ) : null;

  const front = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onJump(card.startSec)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-amber-300 uppercase hover:text-amber-200"
          >
            <ChefHat className="h-3.5 w-3.5" />
            <span>KITCHEN • {card.timestampLabel}</span>
          </button>

          {timerChip ?? (
            <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              {card.servings} servings
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="mt-2.5 flex w-full items-start gap-2.5 text-left"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-xl"
            aria-hidden="true"
          >
            {emoji}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-slate-100">{card.dishName}</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {card.ingredients.length} ingredients • {stagedCount}/{card.ingredients.length} staged
            </p>
          </div>
        </button>

        {/* Convertible Quick-Commerce Actions */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {PROVIDER_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => openProviderAndFlip(id)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition ${PROVIDER_PILL_STYLE[id]}`}
            >
              <ShoppingBag className="h-3 w-3" />
              <span>
                {id === 'swiggy_instamart' ? 'Swiggy' : QUICK_COMMERCE_PROVIDERS[id].name}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={() => onJump(card.startSec)}
          className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/25"
        >
          ▶ Jump {card.timestampLabel}
        </button>

        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
        >
          <span>Flip cart &amp; steps</span>
          <RotateCw className="h-3 w-3" />
        </button>
      </div>
    </div>
  );

  const back = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
            <span>{emoji}</span>
            <span className="truncate">{card.dishName}</span>
          </span>

          <button
            type="button"
            onClick={() => setFlipped(false)}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-amber-400/60"
          >
            <RotateCw className="h-3 w-3" />
            Front
          </button>
        </div>

        {/* Cart vs Steps Toggle */}
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-slate-950 p-0.5 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => setBackTab('cart')}
              className={`rounded-md px-2 py-1 ${
                backTab === 'cart' ? 'bg-amber-500/20 text-amber-200' : 'text-slate-400'
              }`}
            >
              🛒 Add to Cart ({card.ingredients.length})
            </button>
            <button
              type="button"
              onClick={() => setBackTab('steps')}
              className={`rounded-md px-2 py-1 ${
                backTab === 'steps' ? 'bg-amber-500/20 text-amber-200' : 'text-slate-400'
              }`}
            >
              📋 Steps ({card.steps.length})
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyBasket}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] text-slate-300 hover:border-slate-500"
          >
            {copiedBasket ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {copiedBasket ? 'Copied' : 'Copy list'}
          </button>
        </div>

        {backTab === 'cart' ? (
          <div className="mt-2 space-y-2">
            <div className="flex gap-1">
              {PROVIDER_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setProvider(id)}
                  className={`flex-1 rounded-lg border py-1 text-[10px] font-semibold transition ${
                    provider === id
                      ? PROVIDER_PILL_STYLE[id]
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {id === 'swiggy_instamart' ? 'Swiggy' : QUICK_COMMERCE_PROVIDERS[id].name}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {stagedCart.items.map((item) => {
                const staged = Boolean(addedIds[item.id]);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/75 px-2.5 py-1.5 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setAddedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          staged
                            ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                            : 'border-slate-600'
                        }`}
                      >
                        {staged && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate ${staged ? 'text-slate-500 line-through' : 'text-slate-200'}`}>
                          {item.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">{item.quantity}</span>
                      </span>
                    </button>

                    <a
                      href={item.providerUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setAddedIds((prev) => ({ ...prev, [item.id]: true }))}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-semibold text-amber-200 transition hover:border-amber-400"
                    >
                      Add
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
            {card.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
        {timerChip ?? (
          <button
            type="button"
            onClick={() => onJump(card.startSec)}
            className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200"
          >
            ▶ Jump {card.timestampLabel}
          </button>
        )}
        <button
          type="button"
          onClick={() => setFlipped(false)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-400/60"
        >
          Done
        </button>
      </div>
    </div>
  );

  return <FlippableCueCard flipped={flipped} borderClass={borderClass} front={front} back={back} />;
}
