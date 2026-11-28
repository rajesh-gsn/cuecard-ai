import type { AskResponse } from '@cuecard/shared';
import { ArrowUp, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { askVideo } from '../lib/api.js';

interface AskBarProps {
  videoId: string;
  onJump: (sec: number) => void;
}

const SUGGESTIONS = ["What's open?", 'Ingredients?', 'Fact checks?'];

function GeminiSparkIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="cueSparkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="35%" stopColor="#f59e0b" />
          <stop offset="70%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <path
        fill="url(#cueSparkGrad)"
        d="M12 2c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9Z"
      />
    </svg>
  );
}

export function AskBar({ videoId, onJump }: AskBarProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AskResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setResponse(null);
    setError(null);
  }, [videoId]);

  const submitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setLoading(true);
    setError(null);
    try {
      const res = await askVideo(videoId, trimmed);
      setResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to answer right now');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="shrink-0 border-b border-slate-800/80 bg-slate-950/80 px-3 py-2.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="flex items-center gap-1.5 rounded-full border border-slate-700/90 bg-slate-900/90 px-2.5 py-1 focus-within:border-sky-400/80"
      >
        <GeminiSparkIcon className="h-4 w-4 shrink-0" />
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask CueCard about this video…"
          className="min-w-0 flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Ask CueCard"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500 text-slate-950 transition hover:bg-sky-400 disabled:opacity-40"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUp className="h-3.5 w-3.5" />}
        </button>
      </form>

      <div className="mt-1.5 flex items-center gap-1.5 overflow-x-auto">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => void submitQuestion(s)}
            className="shrink-0 rounded-full border border-slate-800 bg-slate-900/70 px-2 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-sky-500/50 hover:text-sky-200"
          >
            {s}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-2 rounded-xl border border-rose-500/30 bg-rose-950/35 px-2.5 py-1.5 text-[11px] text-rose-200">
          {error}
        </div>
      )}

      {response && (
        <div className="mt-2 rounded-xl border border-sky-500/30 bg-slate-900/95 p-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-sky-300 uppercase">
              <GeminiSparkIcon className="h-3.5 w-3.5" />
              <span>Ask CueCard • {response.mode === 'live' ? 'Grounded Gemini' : 'Card Grounded'}</span>
            </div>
            <button
              type="button"
              onClick={() => setResponse(null)}
              aria-label="Dismiss answer"
              className="text-slate-400 hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-200">
            {response.answer}
          </p>

          {response.citations.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {response.citations.map((c) => (
                <button
                  key={c.cardId}
                  type="button"
                  onClick={() => onJump(c.startSec)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-sky-300 transition hover:border-sky-400"
                >
                  <span>{c.timestampLabel}</span>
                  <span className="max-w-[130px] truncate font-sans text-slate-300">{c.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
