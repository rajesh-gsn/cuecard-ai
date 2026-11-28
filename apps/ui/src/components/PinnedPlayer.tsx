import { formatTimestamp, type CueCard } from '@cuecard/shared';
import { Pause, Play, Sparkles } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface PinnedPlayerProps {
  videoId: string;
  videoTitle: string;
  durationSec: number;
  currentSec: number;
  isPlaying: boolean;
  cards: CueCard[];
  onSeek: (sec: number) => void;
  onTogglePlay: () => void;
}

const DEMO_STAGE_IDS = new Set(['blrFood2026', 'ktnChef2026', 'tecFact2026']);

export function PinnedPlayer({
  videoId,
  videoTitle,
  durationSec,
  currentSec,
  isPlaying,
  cards,
  onSeek,
  onTogglePlay,
}: PinnedPlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isStageDemo = DEMO_STAGE_IDS.has(videoId);

  const activeCard = cards.find((c) => currentSec >= c.startSec && currentSec <= c.endSec);

  // Send seek command to embedded YouTube IFrame when currentSec changes from a card tap
  useEffect(() => {
    if (isStageDemo || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      JSON.stringify({ event: 'command', func: 'seekTo', args: [Math.floor(currentSec), true] }),
      '*',
    );
  }, [currentSec, isStageDemo]);

  const pct = durationSec > 0 ? Math.min(100, (currentSec / durationSec) * 100) : 0;

  return (
    <div className="border-b border-slate-800/90 bg-slate-950/95 px-3 py-2.5">
      {isStageDemo ? (
        <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-gradient-to-br from-slate-900 via-[#0d162a] to-slate-950 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
              <Sparkles className="h-3 w-3" />
              Stage Demo Player
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {formatTimestamp(currentSec)} / {formatTimestamp(durationSec)}
            </span>
          </div>

          <p className="mt-1.5 line-clamp-1 text-xs font-semibold text-slate-100">{videoTitle}</p>

          <div className="mt-2 min-h-[34px] rounded-lg border border-slate-800/80 bg-slate-950/70 px-2.5 py-1.5 text-[11px]">
            {activeCard ? (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-slate-200">
                  Active Scene: {activeCard.title}
                </span>
                <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-sky-300">
                  {activeCard.lens}
                </span>
              </div>
            ) : (
              <span className="text-slate-400">
                Tap any Cue Card below to sync &amp; scrub the timeline.
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-black">
          <div className="aspect-video w-full">
            <iframe
              ref={iframeRef}
              title={videoTitle}
              className="h-full w-full"
              src={`https://www.youtube.com/embed/${encodeURIComponent(videoId)}?enablejsapi=1&playsinline=1&rel=0`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* Interactive synced scrubber + Cue Card timeline pins */}
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-sky-500/60 hover:text-sky-300"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>

        <div className="relative flex-1 py-1.5">
          <input
            type="range"
            min={0}
            max={Math.max(1, durationSec)}
            value={Math.min(durationSec, Math.floor(currentSec))}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Synced Video Timeline"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-800 accent-sky-400"
          />
          <div
            className="pointer-events-none absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-sky-500/35"
            style={{ width: `${pct}%` }}
          />
        </div>

        <span className="shrink-0 font-mono text-[11px] text-slate-400">
          {formatTimestamp(currentSec)}
        </span>
      </div>
    </div>
  );
}
