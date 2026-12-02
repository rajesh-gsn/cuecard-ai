import { extractYouTubeVideoId, formatTimestamp, type CueCard, type CueTimeline, type Lens } from '@cuecard/shared';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Eye,
  Loader2,
  RefreshCw,
  Share2,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AskBar } from './components/AskBar.js';
import { ExportDrawer } from './components/ExportDrawer.js';
import { KitchenCardView } from './components/KitchenCardView.js';
import { PinnedPlayer } from './components/PinnedPlayer.js';
import { ReceiptCardView } from './components/ReceiptCardView.js';
import { TravelCardView } from './components/TravelCardView.js';
import {
  analyzeVideo,
  checkoutUrl,
  fetchDemos,
  fetchHealth,
  fetchQuote,
  PaymentRequiredError,
  type ApiHealth,
  type BillingQuote,
  type DemoPreset,
  type PaymentRequiredInfo,
} from './lib/api.js';
import {
  closeInPageDrawer,
  getHostVideoState,
  isChromeSidePanel,
  isInPageDrawer,
  isYouTubeHostAttached,
  readIncomingShareUrl,
  seekYouTubeHost,
  subscribeHostPlayerEvents,
} from './lib/playerBridge.js';

type FilterLens = 'all' | Lens;

interface Paywall {
  info: PaymentRequiredInfo;
  /** What to re-run once the video is sponsored. */
  retry: { url: string; deepScan: boolean; startSec?: number };
}

const WINDOW_SEC = 120;

const LENS_TABS: Array<{ id: FilterLens; label: string; glyph: string; tone: string }> = [
  { id: 'all', label: 'All', glyph: '✦', tone: 'text-gold' },
  { id: 'travel', label: 'Travel', glyph: '♠', tone: 'text-slate-200' },
  { id: 'kitchen', label: 'Kitchen', glyph: '♥', tone: 'text-rose-400' },
  { id: 'receipt', label: 'Receipt', glyph: '♦', tone: 'text-amber-400' },
];

function DeckLogo() {
  return (
    <div className="relative h-8 w-8" aria-hidden="true">
      <div className="absolute inset-0 -rotate-12 rounded-md border border-gold-dim bg-table-rail" />
      <div className="absolute inset-0 rotate-6 rounded-md border border-gold bg-paper text-center font-display text-[17px] leading-8 font-bold text-suit-spade">
        ♠
      </div>
    </div>
  );
}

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
  /** Video id currently open in the YouTube tab (extension only). */
  const [hostVideoId, setHostVideoId] = useState<string | null>(null);
  const [paywall, setPaywall] = useState<Paywall | null>(null);
  const [quote, setQuote] = useState<BillingQuote | null>(null);

  const inSidePanel = useMemo(() => isChromeSidePanel(), []);
  const inPage = useMemo(() => isInPageDrawer(), []);
  const attachedToYouTube = useMemo(() => isYouTubeHostAttached(), []);

  const runAnalyze = useCallback(
    async (targetUrl: string, forceRefresh = false, deepScan = false, startSec?: number) => {
      setLoading(true);
      setLoadingDeepScan(deepScan);
      setError(null);
      setUrlInput(targetUrl);
      try {
        const data = await analyzeVideo(
          targetUrl,
          forceRefresh,
          deepScan,
          startSec !== undefined ? { startSec, windowSec: WINDOW_SEC } : undefined,
        );
        setPaywall(null);
        setTimeline(data);
        setSummaryOpen(false);
        setCurrentSec(startSec ?? data.cards[0]?.startSec ?? 0);
        setIsPlaying(false);
        const id = extractYouTubeVideoId(targetUrl);
        if (id) setHostVideoId((prev) => prev ?? id);
      } catch (err) {
        if (err instanceof PaymentRequiredError) {
          setPaywall({ info: err.info, retry: { url: targetUrl, deepScan, startSec } });
        } else {
          setError(err instanceof Error ? err.message : 'Unable to analyze YouTube URL');
        }
      } finally {
        setLoading(false);
        setLoadingDeepScan(false);
      }
    },
    [],
  );

  /** Extension: pull the active tab's video + playhead and analyze the next 2 minutes from there. */
  const handleSync = useCallback(
    async (forceRefresh = false) => {
      setError(null);
      const host = await getHostVideoState();
      if (!host) {
        setError('Open a YouTube video in the active tab, then press Sync.');
        return;
      }
      const id = extractYouTubeVideoId(host.url);
      if (id) setHostVideoId(id);
      await runAnalyze(host.url, forceRefresh, false, host.seconds);
    },
    [runAnalyze],
  );

  const handleNextWindow = () => {
    if (!timeline?.window) return;
    void runAnalyze(timeline.videoUrl, false, false, timeline.window.endSec);
    void seekYouTubeHost(timeline.window.endSec);
  };

  useEffect(() => {
    void fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));

    if (attachedToYouTube) {
      // Extension: nothing is analyzed until the user presses Sync (no surprise Gemini calls).
      return;
    }

    void fetchDemos()
      .then((res) => setPresets(res.presets))
      .catch(() => setPresets([]));

    const sharedUrl = readIncomingShareUrl();
    void runAnalyze(sharedUrl ?? 'https://www.youtube.com/watch?v=blrFood2026');
  }, [attachedToYouTube, runAnalyze]);

  // Extension: track playhead + which video the tab is on, but never re-analyze automatically.
  useEffect(() => {
    if (!attachedToYouTube) return;
    return subscribeHostPlayerEvents(
      (sec, url) => {
        setCurrentSec(sec);
        const id = url ? extractYouTubeVideoId(url) : null;
        if (id) setHostVideoId(id);
      },
      (newUrl) => {
        const id = extractYouTubeVideoId(newUrl);
        if (id) setHostVideoId(id);
      },
    );
  }, [attachedToYouTube]);

  // While the paywall is up, watch for the payment to land and then continue by itself.
  useEffect(() => {
    if (!paywall) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    const check = async () => {
      const q = await fetchQuote(paywall.info.videoId);
      if (cancelled || !q) return;
      setQuote(q);
      if (q.free || q.status === 'active') {
        setPaywall(null);
        void runAnalyze(paywall.retry.url, false, paywall.retry.deepScan, paywall.retry.startSec);
      }
    };
    void check();
    const id = window.setInterval(() => void check(), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [paywall, runAnalyze]);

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
    if (!timeline || paywall) return [];
    if (lensFilter === 'all') return timeline.cards;
    return timeline.cards.filter((c) => c.lens === lensFilter);
  }, [timeline, lensFilter, paywall]);

  /** Why the deck may no longer match what the user is watching (extension only). */
  const syncHint = useMemo(() => {
    if (!attachedToYouTube || !timeline || loading) return null;
    if (hostVideoId && hostVideoId !== timeline.videoId) return 'You switched videos — press Sync.';
    if (timeline.window && (currentSec < timeline.window.startSec || currentSec > timeline.window.endSec)) {
      return 'Playhead left the analyzed window — press Sync.';
    }
    return null;
  }, [attachedToYouTube, timeline, loading, hostVideoId, currentSec]);

  const renderCard = (card: CueCard, index: number) => {
    const isActive = currentSec >= card.startSec && currentSec <= card.endSec;
    const common = { isActive, onJump: handleJump, dealIndex: index };
    if (card.lens === 'travel') return <TravelCardView key={card.id} card={card} {...common} />;
    if (card.lens === 'kitchen') return <KitchenCardView key={card.id} card={card} {...common} />;
    return <ReceiptCardView key={card.id} card={card} {...common} />;
  };

  return (
    <div className="table-surface flex min-h-screen justify-center">
      <div
        className={`flex h-screen w-full flex-col ${
          attachedToYouTube ? 'max-w-none' : 'max-w-[380px] border-x border-gold-dim/20 shadow-2xl'
        }`}
      >
        {/* Table rail header */}
        <header className="shrink-0 border-b border-gold-dim/30 bg-table-deep/90 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <DeckLogo />
              <div>
                <h1 className="font-display text-[15px] leading-tight font-bold tracking-tight text-gold">
                  CueCard
                </h1>
                <p className="text-[10px] text-slate-400">
                  {inPage ? 'YouTube drawer' : inSidePanel ? 'YouTube side panel' : 'Web & mobile deck'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  health?.effectiveMode === 'live'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-gold-dim/50 bg-gold/10 text-gold'
                }`}
              >
                <Zap className="h-2.5 w-2.5" />
                {health?.effectiveMode === 'live'
                  ? 'Live Gemini'
                  : health?.effectiveMode === 'standalone'
                    ? 'Standalone'
                    : 'Demo'}
              </span>

              {timeline && (
                <button
                  type="button"
                  onClick={() => setExportOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-gold px-2 py-1 text-[11px] font-semibold text-table-deep transition hover:brightness-110"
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

          {attachedToYouTube ? (
            /* Extension: one primary control — sync with the video playing in the tab */
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSync()}
                disabled={loading}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gold px-3 py-2 text-xs font-bold text-table-deep transition hover:brightness-110 disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                Sync with video
                <span className="font-mono text-[10px] font-medium opacity-70">
                  · next {WINDOW_SEC / 60} min
                </span>
              </button>
            </div>
          ) : (
            /* Web / PWA: paste or pick a video */
            <>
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
                  className="min-w-0 flex-1 rounded-xl border border-gold-dim/30 bg-table px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-gold focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handlePasteClipboard}
                  title="Paste link from clipboard"
                  className="rounded-xl border border-gold-dim/30 bg-table p-1.5 text-slate-300 hover:border-gold hover:text-gold"
                >
                  <ClipboardPaste className="h-4 w-4" />
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-xl bg-gold px-3 py-1.5 text-xs font-bold text-table-deep transition hover:brightness-110 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  Deal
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
                            ? 'border-gold bg-gold/15 text-gold'
                            : 'border-gold-dim/25 bg-table text-slate-400 hover:border-gold-dim hover:text-slate-200'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </header>

        {/* Analyzed-window strip (extension) */}
        {attachedToYouTube && timeline?.window && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gold-dim/20 bg-table-rail/70 px-3 py-1.5 text-[11px]">
            <span className="font-mono text-slate-300">
              <span className="text-gold">♠</span> Analyzed {formatTimestamp(timeline.window.startSec)}–
              {formatTimestamp(timeline.window.endSec)}
            </span>
            <button
              type="button"
              onClick={handleNextWindow}
              disabled={loading}
              className="inline-flex items-center gap-0.5 rounded-md border border-gold-dim/40 px-2 py-0.5 font-medium text-gold transition hover:bg-gold/10 disabled:opacity-40"
            >
              Next {WINDOW_SEC / 60} min
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        )}

        {syncHint && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
            <span>{syncHint}</span>
            <button
              type="button"
              onClick={() => void handleSync()}
              className="font-semibold text-gold underline-offset-2 hover:underline"
            >
              Sync
            </button>
          </div>
        )}

        {/* Pinned 35% Mobile/PWA Player (Hidden when docked next to YouTube) */}
        {!attachedToYouTube && timeline && !paywall && (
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
        {timeline && !paywall && <AskBar videoId={timeline.videoId} onJump={handleJump} />}

        {/* Suit tabs + telemetry */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gold-dim/20 bg-table-deep/60 px-3 py-2">
          <div className="flex items-center gap-1" role="tablist" aria-label="Filter by suit">
            {LENS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={lensFilter === tab.id}
                onClick={() => setLensFilter(tab.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  lensFilter === tab.id
                    ? 'bg-paper text-suit-spade shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  className={
                    lensFilter === tab.id
                      ? tab.id === 'kitchen'
                        ? 'text-suit-heart'
                        : tab.id === 'receipt'
                          ? 'text-suit-diamond'
                          : ''
                      : tab.tone
                  }
                >
                  {tab.glyph}
                </span>
                {tab.label}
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
              {!health?.billingEnabled &&
                timeline.mode === 'live' &&
                (timeline.analysisMethod === 'summary' || timeline.analysisMethod === 'transcript') && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void runAnalyze(timeline.videoUrl, true, true, timeline.window?.startSec)}
                    title="Deep pass: analyze the actual video frames + audio (slower)"
                    className="inline-flex items-center gap-1 rounded border border-gold-dim/40 bg-table px-1.5 py-0.5 text-[10px] font-medium text-gold transition hover:border-gold disabled:opacity-40"
                  >
                    <Eye className="h-2.5 w-2.5" />
                    OCR
                  </button>
                )}
              {!health?.billingEnabled && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    attachedToYouTube ? void handleSync(true) : void runAnalyze(timeline.videoUrl, true, false)
                  }
                  title="Re-run extraction (bypass cache)"
                  className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-gold disabled:opacity-40"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable deck */}
        <main className="flex-1 space-y-3.5 overflow-y-auto px-3 py-3.5">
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
            <div className="flex items-center gap-2.5 rounded-xl border border-gold-dim/40 bg-table-rail/80 p-3 text-xs text-slate-100">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-gold" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {loadingDeepScan
                    ? `Deep-scanning video frames with Gemini… (${elapsedSec}s)`
                    : attachedToYouTube
                      ? `Dealing cards from this ${WINDOW_SEC / 60}-minute stretch… (${elapsedSec}s)`
                      : `Summarizing video & dealing Cue Cards… (${elapsedSec}s)`}
                </div>
                <div className="text-[11px] text-slate-400">
                  {loadingDeepScan
                    ? 'Reading visual signboards & overlays (~20-35s).'
                    : 'Gemini video summary → grounded Cue Cards.'}
                </div>
              </div>
            </div>
          )}

          {paywall && !loading && (
            <article
              className="cue-face pc-face pc-paper suit-spade pc-deal"
              aria-live="polite"
            >
              <div className="pc-inner">
                <div className="pc-rail">
                  <div className="pc-index" aria-hidden="true">
                    <span className="pc-rank">₹{paywall.info.priceInr}</span>
                    <span className="pc-pip">♠</span>
                  </div>
                </div>
                <div className="pc-body">
                  <h3 className="text-sm font-semibold text-slate-100">
                    {paywall.info.code === 'window_cap'
                      ? 'This video needs another sponsor'
                      : 'Be the first to sponsor this video'}
                  </h3>
                  {quote?.title && <p className="mt-1 line-clamp-2 text-xs text-slate-300">{quote.title}</p>}
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                    {paywall.info.code === 'window_cap'
                      ? `Every sponsored stretch of this video has been used. ₹${paywall.info.priceInr} adds ${paywall.info.maxWindows} more, for everyone.`
                      : `Nobody has processed this video yet. One ₹${paywall.info.priceInr} payment pays for it once, and then everyone who opens it gets the cards for free.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => window.open(checkoutUrl(paywall.info.videoId), '_blank', 'noopener')}
                    className="mt-3 w-full rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-950 transition hover:opacity-90"
                  >
                    Sponsor for ₹{paywall.info.priceInr}
                  </button>
                  <p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Waiting for payment — this continues automatically.
                  </p>
                </div>
              </div>
            </article>
          )}

          {/* Empty state (extension, before the first Sync) */}
          {attachedToYouTube && !timeline && !loading && !paywall && (
            <div className="pt-6 text-center">
              <div className="pc-back mx-auto flex h-44 w-32 items-center justify-center">
                <span className="font-display text-4xl text-gold">♠</span>
              </div>
              <h2 className="mt-4 font-display text-base font-bold text-gold">Ready when you are</h2>
              <p className="mx-auto mt-1 max-w-[260px] text-xs leading-relaxed text-slate-400">
                Play a YouTube video, then press <strong className="text-slate-200">Sync with video</strong> to
                deal Cue Cards for the next {WINDOW_SEC / 60} minutes from where you are.
              </p>
            </div>
          )}

          {timeline?.videoSummary && !paywall && (
            <div className="rounded-xl border border-gold-dim/25 bg-table-rail/70 px-3 py-2">
              <button
                type="button"
                onClick={() => setSummaryOpen((v) => !v)}
                className="flex w-full items-center justify-between text-left text-[11px] font-semibold text-gold"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Gemini Video Summary
                </span>
                {summaryOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
              {summaryOpen && (
                <div className="mt-2 max-h-48 overflow-y-auto border-t border-gold-dim/20 pt-2 text-[11px] leading-relaxed whitespace-pre-line text-slate-300">
                  {timeline.videoSummary}
                </div>
              )}
            </div>
          )}

          <div className={loading ? 'space-y-3.5 opacity-50 transition-opacity' : 'space-y-3.5'}>
            {filteredCards.map(renderCard)}
          </div>

          {!loading && timeline && !paywall && filteredCards.length === 0 && (
            <div className="rounded-xl border border-gold-dim/25 bg-table-rail/50 p-4 text-center text-xs text-slate-400">
              {timeline.cards.length === 0 && timeline.window
                ? 'Nothing cue-worthy in this stretch. Try the next window.'
                : (
                    <>
                      No Cue Cards matched the <strong className="text-slate-200">{lensFilter}</strong> suit.
                    </>
                  )}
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
