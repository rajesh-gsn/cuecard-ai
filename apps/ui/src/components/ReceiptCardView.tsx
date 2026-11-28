import type { ReceiptCard } from '@cuecard/shared';
import { Check, CheckCircle2, Copy, ExternalLink, HelpCircle, RotateCw, ShieldCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { FlippableCueCard } from './FlippableCueCard.js';

interface ReceiptCardViewProps {
  card: ReceiptCard;
  isActive: boolean;
  onJump: (sec: number) => void;
}

export function ReceiptCardView({ card, isActive, onJump }: ReceiptCardViewProps) {
  const [flipped, setFlipped] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const emoji =
    card.emoji ??
    (card.verdict === 'VERIFIED' ? '✅' : card.verdict === 'DISPUTED' ? '❌' : '⚖️');

  const badgeConfig =
    card.verdict === 'VERIFIED'
      ? {
          icon: CheckCircle2,
          label: 'Verified Claim',
          cls: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
        }
      : card.verdict === 'DISPUTED'
        ? {
            icon: XCircle,
            label: 'Disputed Claim',
            cls: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
          }
        : {
            icon: HelpCircle,
            label: 'Nuanced Claim',
            cls: 'border-indigo-400/40 bg-indigo-500/20 text-indigo-200',
          };

  const VerdictIcon = badgeConfig.icon;
  const borderClass = isActive
    ? 'border-indigo-400 bg-indigo-950/30 shadow-[0_0_0_1px_rgba(129,140,248,0.4)]'
    : 'border-indigo-500/35 bg-slate-900/90 hover:border-indigo-400/65';

  const copyReceipt = async () => {
    const sourcesText = card.sources.map((s) => `- ${s.publisher}: ${s.url}`).join('\n');
    await navigator.clipboard.writeText(
      `[${card.verdict}] ${card.title} (@ ${card.timestampLabel})\nClaim: "${card.claim}"\nSummary: ${card.summary}\nSources:\n${sourcesText}`,
    );
    setCopiedReceipt(true);
    setTimeout(() => setCopiedReceipt(false), 1800);
  };

  const front = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onJump(card.startSec)}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-indigo-300 uppercase hover:text-indigo-200"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>RECEIPT • {card.timestampLabel}</span>
          </button>

          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeConfig.cls}`}
          >
            <VerdictIcon className="h-3 w-3" />
            {badgeConfig.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="mt-2.5 flex w-full items-start gap-2.5 text-left"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-xl"
            aria-hidden="true"
          >
            {emoji}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-slate-100">{card.title}</h3>
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-300">{card.summary}</p>
          </div>
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={() => onJump(card.startSec)}
          className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/25"
        >
          ▶ Jump {card.timestampLabel}
        </button>

        <button
          type="button"
          onClick={() => setFlipped(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-indigo-400/60 hover:text-indigo-200"
        >
          <span>Flip proof ({card.sources.length})</span>
          <RotateCw className="h-3 w-3" />
        </button>
      </div>
    </div>
  );

  const back = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-300">
            <span>{emoji}</span>
            <span>Fact-Check Receipt</span>
          </span>

          <button
            type="button"
            onClick={() => setFlipped(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-indigo-400/60"
          >
            <RotateCw className="h-3 w-3" />
            Front
          </button>
        </div>

        <p className="mt-2 rounded-lg bg-slate-950/75 px-2.5 py-2 text-xs italic text-slate-300">
          “{card.claim}”
        </p>

        <p className="mt-2 text-xs leading-relaxed text-slate-200">{card.summary}</p>

        {card.ocrText && (
          <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 font-mono text-[10px] text-slate-300">
            On-Screen OCR: {card.ocrText}
          </div>
        )}

        <div className="mt-2.5 space-y-1.5">
          {card.sources.map((src, idx) => (
            <a
              key={idx}
              href={src.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-indigo-200 transition hover:border-indigo-400/60"
            >
              <span className="truncate">
                <strong className="text-indigo-300">{src.publisher}:</strong> {src.title}
              </span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={() => onJump(card.startSec)}
          className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
        >
          ▶ Jump {card.timestampLabel}
        </button>

        <button
          type="button"
          onClick={copyReceipt}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-indigo-400/60"
        >
          {copiedReceipt ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          {copiedReceipt ? 'Copied Receipt' : 'Copy Receipt'}
        </button>
      </div>
    </div>
  );

  return <FlippableCueCard flipped={flipped} borderClass={borderClass} front={front} back={back} />;
}
