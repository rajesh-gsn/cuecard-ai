import { extractYouTubeVideoId, type CueCard, type CueTimeline, type Lens } from '@cuecard/shared';
import { ChevronDown, ChevronUp, ClipboardPaste, Eye, Layers, Loader2, RefreshCw, Share2, Sparkles, X, Zap } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AskBar } from './components/AskBar.js';
import { ExportDrawer } from './components/ExportDrawer.js';
import { KitchenCardView } from './components/KitchenCardView.js';
import { PinnedPlayer } from './components/PinnedPlayer.js';
import { ReceiptCardView } from './components/ReceiptCardView.js';
import { TravelCardView } from './components/TravelCardView.js';
import { analyzeVideo, fetchDemos, fetchHealth, type ApiHealth, type DemoPreset } from './lib/api.js';
import {
  closeInPageDrawer,
  getActiveYouTubeTabUrl,
  isChromeSidePanel,
  isInPageDrawer,
  isYouTubeHostAttached,
  readIncomingShareUrl,
  seekYouTubeHost,
  subscribeHostPlayerEvents,
} from './lib/playerBridge.js';

type FilterLens = 'all' | Lens;

export function App() {
  const [urlInput, setUrlInput] = useState('https://www.youtube.com/watch?v=blrFood2026');
  const [presets, setPresets] = useState<DemoPreset[]>([]);
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [timeline, setTimeline] = useState<CueTimeline | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingDeepScan, setLoadingDeepScan] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [lensFilter, setLensFilter] = useState<FilterLens>('all');
  const [currentSec, setCurrentSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const inSidePanel = useMemo(() => isChromeSidePanel(), []);
  const inPage = useMemo(() => isInPageDrawer(), []);
  const attachedToYouTube = useMemo(() => isYouTubeHostAttached(), []);

  const runAnalyze = useCallback(async (targetUrl: string, forceRefresh = false, deepScan = false) => {
    setLoading(true);
    setLoadingDeepScan(deepScan);
    setError(null);
    setUrlInput(targetUrl);
    try {
      const data = await analyzeVideo(targetUrl, forceRefresh, deepScan);
      setTimeline(data);
      setSummaryOpen(false);
      setCurrentSec(data.cards[0]?.startSec ?? 0);
      setIsPlaying(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze YouTube URL');
    } finally {
      setLoading(false);
      setLoadingDeepScan(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));

    void fetchDemos()
      .then((res) => setPresets(res.presets))
      .catch(() => setPresets([]));

    const sharedUrl = readIncomingShareUrl();
    if (sharedUrl) {
      void runAnalyze(sharedUrl);
      return;
    }

    if (attachedToYouTube) {
      void getActiveYouTubeTabUrl().then((tabUrl) => {
        if (tabUrl && /youtube\.com|youtu\.be/i.test(tabUrl)) {
          void runAnalyze(tabUrl);
        } else {
          void runAnalyze('https://www.youtube.com/watch?v=blrFood2026');
        }
      });
    } else {
      void runAnalyze('https://www.youtube.com/watch?v=blrFood2026');
    }
  }, [attachedToYouTube, runAnalyze]);

  useEffect(() => {
    if (!attachedToYouTube) return;
    return subscribeHostPlayerEvents(
      (sec) => {
        setCurrentSec(sec);
      },
      (newUrl) => {
        const nextId = extractYouTubeVideoId(newUrl);
        if (nextId && nextId !== timeline?.videoId) {
          void runAnalyze(newUrl);
        }
      },
    );
  }, [attachedToYouTube, timeline?.videoId, runAnalyze]);

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [loading]);

  useEffect(() => {
    if (!isPlaying || !timeline) return;
    const id = window.setInterval(() => {
      setCurrentSec((prev) => {
        const next = prev + 1;
        return next >= timeline.durationSec ? 0 : next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, timeline]);

  const handleJump = async (sec: number) => {
    setCurrentSec(sec);
    if (attachedToYouTube) {
      await seekYouTubeHost(sec);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        await runAnalyze(clip.trim());
      }
    } catch {
      setError('Clipboard permission unavailable — paste your YouTube link into the input box.');
    }
  };

  const filteredCards = useMemo(() => {
    if (!timeline) return [];
    if (lensFilter === 'all') return timeline.cards;
    return timeline.cards.filter((c) => c.lens === lensFilter);
  }, [timeline, lensFilter]);

  const renderCard = (card: CueCard) => {
    const isActive = currentSec >= card.startSec && currentSec <= card.endSec;
    if (card.lens === 'travel') {
      return <TravelCardView key={card.id} card={card} isActive={isActive} onJump={handleJump} />;
    }
    if (card.lens === 'kitchen') {
      return <KitchenCardView key={card.id} card={card} isActive={isActive} onJump={handleJump} />;
    }
    return <ReceiptCardView key={card.id} card={card} isActive={isActive} onJump={handleJump} />;
  };

  return (
    <div className="flex min-h-screen justify-center bg-[#070b14]">
      <div
        className={`flex h-screen w-full flex-col bg-[#0b1120] ${
          attachedToYouTube ? 'max-w-none' : 'max-w-[380px] border-x border-slate-800/80 shadow-2xl'
        }`}
      >
        {/* Top Header */}
        <header className="shrink-0 border-b border-slate-800/90 bg-slate-950/90 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 text-slate-950">
                <Layers className="h-4 w-4 stroke-[2.5]" />
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-slate-100">CueCard AI</h1>
                <p className="text-[10px] text-slate-400">
                  {inPage ? 'Ask CueCard • YouTube Panel' : inSidePanel ? 'Chrome Side Panel' : '380px Web & Mobile PWA'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  health?.effectiveMode === 'live'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                }`}
              >
                <Zap className="h-2.5 w-2.5" />
                {health?.effectiveMode === 'live'
                  ? 'Live Gemini'
                  : health?.effectiveMode === 'standalone'
                    ? 'Standalone'
                    : 'Demo Mode'}
              </span>

              {timeline && (
                <button
                  type="button"
                  onClick={() => setExportOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2 py-1 text-[11px] font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  <Share2 className="h-3 w-3" />
                  Export
                </button>
              )}

              {inPage && (
                <button
                  type="button"
                  onClick={closeInPageDrawer}
                  aria-label="Close CueCard panel"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* YouTube URL Form + iOS/Mobile 1-tap Paste */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAnalyze(urlInput);
            }}
            className="mt-2.5 flex items-center gap-1.5"
          >
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste YouTube URL or ID…"
              className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handlePasteClipboard}
              title="Paste link from clipboard"
              className="rounded-xl border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white"
            >
              <ClipboardPaste className="h-4 w-4" />
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Go
            </button>
          </form>

          {presets.length > 0 && (
            <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
              {presets.map((p) => {
                const selected = timeline?.videoId === p.videoId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void runAnalyze(p.url)}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-medium transition ${
                      selected
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        {/* Pinned 35% Mobile/PWA Player (Hidden when docked next to YouTube) */}
        {!attachedToYouTube && timeline && (
          <div className="shrink-0">
            <PinnedPlayer
              videoId={timeline.videoId}
              videoTitle={timeline.videoTitle}
              durationSec={timeline.durationSec}
              currentSec={currentSec}
              isPlaying={isPlaying}
              cards={timeline.cards}
              onSeek={(sec) => {
                void handleJump(sec);
              }}
              onTogglePlay={() => setIsPlaying((p) => !p)}
            />
          </div>
        )}

        {/* Ask CueCard conversational prompt bar */}
        {timeline && <AskBar videoId={timeline.videoId} onJump={handleJump} />}

        {/* Lens Filter Bar + Latency/Cache Telemetry */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-950/60 px-3 py-2">
          <div className="flex items-center gap-1">
            {(['all', 'travel', 'kitchen', 'receipt'] as const).map((lens) => (
              <button
                key={lens}
                type="button"
                onClick={() => setLensFilter(lens)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold capitalize transition ${
                  lensFilter === lens ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {lens}
              </button>
            ))}
          </div>

          {timeline && (
            <div className="flex items-center gap-1">
              <span className="font-mono text-[10px] text-slate-400">
                {timeline.cacheHit
                  ? '⚡ Cache'
                  : timeline.analysisMethod === 'summary'
                    ? '✨ Summary'
                    : timeline.analysisMethod === 'transcript'
                      ? '📝 Fast'
                      : timeline.mode === 'live'
                        ? '🎬 Deep OCR'
                        : 'Demo'}{' '}
                • {timeline.latencyMs}ms
              </span>
              {timeline.mode === 'live' &&
                (timeline.analysisMethod === 'summary' || timeline.analysisMethod === 'transcript') && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void runAnalyze(timeline.videoUrl, true, true)}
                    title="Run Deep Video OCR scan (single-pass full frame + audio + search)"
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-sky-300 transition hover:border-sky-400 disabled:opacity-40"
                  >
                    <Eye className="h-2.5 w-2.5" />
                    OCR
                  </button>
                )}
              <button
                type="button"
                disabled={loading}
                onClick={() => void runAnalyze(timeline.videoUrl, true, false)}
                title="Re-run extraction (bypass cache)"
                className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-sky-300 disabled:opacity-40"
              >
                <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Cue Card Deck */}
        <main className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {timeline?.fallbackReason && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/35 p-2.5 text-[11px] text-amber-200">
              <strong>Live Gemini fallback:</strong> {timeline.fallbackReason}
            </div>
          )}

          {loading && (
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-500/40 bg-sky-950/40 p-3 text-xs text-sky-100">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-400" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {loadingDeepScan
                    ? `Deep-scanning video frames with Gemini… (${elapsedSec}s)`
                    : `Summarizing video & generating Cue Cards… (${elapsedSec}s)`}
                </div>
                <div className="text-[11px] text-sky-300/80">
                  {loadingDeepScan
                    ? 'Reading visual signboards & overlays (~20-35s).'
                    : 'Step 1: Gemini video summary → Step 2: Grounded Cue Cards (~10-15s).'}
                </div>
              </div>
            </div>
          )}

          {timeline?.videoSummary && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2">
              <button
                type="button"
                onClick={() => setSummaryOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left text-[11px] font-semibold text-sky-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Gemini Video Summary
                </span>
                {summaryOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
              {summaryOpen && (
                <div className="mt-2 max-h-48 overflow-y-auto whitespace-pre-line border-t border-slate-800/80 pt-2 text-[11px] leading-relaxed text-slate-300">
                  {timeline.videoSummary}
                </div>
              )}
            </div>
          )}

          <div className={loading ? 'space-y-3 opacity-50 transition-opacity' : 'space-y-3'}>
            {filteredCards.map(renderCard)}
          </div>

          {!loading && timeline && filteredCards.length === 0 && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-center text-xs text-slate-400">
              No Cue Cards matched the <strong className="text-slate-200">{lensFilter}</strong> lens.
            </div>
          )}
        </main>
      </div>

      {timeline && (
        <ExportDrawer
          videoId={timeline.videoId}
          open={exportOpen}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
export default App;
