import type { DispatchResult, DispatchTarget, QuickCommerceProviderType } from '@cuecard/shared';
import { Calendar, Check, Copy, Download, ExternalLink, ListChecks, Map, ShoppingBag, Terminal, X } from 'lucide-react';
import { useState } from 'react';
import { dispatchAction } from '../lib/api.js';

interface ExportDrawerProps {
  videoId: string;
  open: boolean;
  onClose: () => void;
}

const TARGETS: Array<{
  id: DispatchTarget;
  label: string;
  sub: string;
  icon: typeof Map;
  provider?: QuickCommerceProviderType;
}> = [
  {
    id: 'commerce_cart',
    provider: 'zepto',
    label: 'Quick-Commerce Cart (Zepto)',
    sub: 'Stage kitchen ingredients for Zepto / Blinkit / Swiggy',
    icon: ShoppingBag,
  },
  {
    id: 'maps_route',
    label: 'Maps Route & GeoJSON',
    sub: 'Multi-stop Google Maps link + .geojson',
    icon: Map,
  },
  {
    id: 'grocery_tasks',
    label: 'Grocery & Task List',
    sub: 'Normalized Markdown checklist',
    icon: ListChecks,
  },
  {
    id: 'calendar_ics',
    label: 'Calendar Schedule',
    sub: 'RFC 5545 .ics + MCP tool call',
    icon: Calendar,
  },
];

export function ExportDrawer({ videoId, open, onClose }: ExportDrawerProps) {
  const [loadingTarget, setLoadingTarget] = useState<DispatchTarget | null>(null);
  const [result, setResult] = useState<DispatchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const runTarget = async (target: DispatchTarget, provider?: QuickCommerceProviderType) => {
    setLoadingTarget(target);
    setError(null);
    setCopied(false);
    try {
      const res = await dispatchAction(videoId, target, undefined, provider);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setLoadingTarget(null);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!result) return;
    const blob = new Blob([result.content], { type: result.mimeType ?? 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename ?? `cuecard-${result.target}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-2 backdrop-blur-xs sm:items-center">
      <div className="w-full max-w-[380px] rounded-2xl border border-slate-700 bg-slate-950 p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-100">1-Click Hybrid MCP Dispatch</h2>
            <p className="text-[11px] text-slate-400">
              Export verified cards to Maps, Tasks, or Calendar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid gap-2">
          {TARGETS.map((item) => {
            const Icon = item.icon;
            const active = result?.target === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={loadingTarget !== null}
                onClick={() => runTarget(item.id, item.provider)}
                className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-900/80 hover:border-slate-600'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-sky-300">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-100">{item.label}</div>
                  <div className="truncate text-[11px] text-slate-400">{item.sub}</div>
                </div>
                {loadingTarget === item.id && (
                  <span className="text-[10px] font-medium text-sky-300">Running…</span>
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div className="text-xs font-medium text-emerald-300">{result.summary}</div>

            <div className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-2 py-1.5 font-mono text-[10px] text-slate-300">
              <Terminal className="h-3 w-3 shrink-0 text-sky-400" />
              <span className="truncate">
                MCP: {result.mcpToolCall.server} → {result.mcpToolCall.tool}
              </span>
            </div>

            <pre className="max-h-36 overflow-auto rounded-lg bg-slate-950 p-2 font-mono text-[10px] text-slate-300">
              {result.content}
            </pre>

            <div className="flex flex-wrap gap-2">
              {result.primaryUrl && (
                <a
                  href={result.primaryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Open Maps
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}

              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-slate-500"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-slate-500"
              >
                <Download className="h-3 w-3" />
                {result.filename ?? 'Download'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
