import {
  CueCardSchema,
  type CueCard,
  type CueTimeline,
  formatTimestamp,
  toCanonicalYouTubeUrl,
} from '@cuecard/shared';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import { fetchYouTubeContext, formatContextPrompt, type YouTubeContext } from './transcript.js';

const GeminiRawOutputSchema = z.object({
  videoTitle: z.string().default('Analyzed YouTube Video'),
  channelName: z.string().default('YouTube Creator'),
  durationSec: z.coerce.number().positive().default(600),
  cards: z.array(z.record(z.unknown())).default([]),
});

const SYSTEM_PROMPT = `You are CueCard AI, an autonomous multimodal video-to-action engine.
Analyze the provided YouTube video (frames, on-screen OCR text, and audio) in a single pass.
Extract actionable Cue Cards across three lenses (always set "lens" explicitly on every card):
1. "travel": Physical venues, cafes, restaurants, landmarks. Include lens:"travel", placeName, address, lat (number), lng (number), stopOrder (int >= 1), status ("OPEN_NOW"|"CLOSED"|"UNVERIFIED"), driveMinutes (number).
2. "kitchen": Recipes or prep steps. Include lens:"kitchen", dishName, servings (int >= 1), ingredients ([{id,name,quantity,aisle}]), steps (string[]), timerSeconds (optional int > 0), timerLabel.
3. "receipt": Verifiable factual claims, stats, nutritional/technical specs, or historical statements. Fact-check with Google Search grounding and return lens:"receipt", verdict ("VERIFIED"|"NUANCED"|"DISPUTED"), claim, summary, and sources ([{title,publisher,url}]).

Even for informational/tech videos, extract key verifiable statements as "receipt" Cue Cards so cards is non-empty when facts or instructions appear.

Always include startSec (number), endSec (number, ~3s buffer), confidence (0..1), title, a single representative emoji (e.g. "☕", "🌶️", "🧾"), and optional ocrText.
Return ONLY valid JSON (no markdown commentary outside the JSON object) matching:
{
  "videoTitle": string,
  "channelName": string,
  "durationSec": number,
  "cards": Array<TravelCard | KitchenCard | ReceiptCard>
}`;

/**
 * Strips optional markdown code fences and extracts the outermost JSON object from Gemini output.
 */
export function extractJsonFromGeminiText(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Gemini returned non-JSON response.');
  }
}

function normalizeGeminiCard(raw: Record<string, unknown>, idx: number, videoUrl: string): Record<string, unknown> {
  const startSec = Math.max(0, Number(raw.startSec ?? 0) || 0);
  const endSec = Math.max(startSec + 5, Number(raw.endSec ?? startSec + 30) || startSec + 30);
  const lens = typeof raw.lens === 'string' ? raw.lens.toLowerCase().trim() : '';
  const id = typeof raw.id === 'string' && raw.id ? raw.id : `live-${idx + 1}`;
  const timestampLabel =
    typeof raw.timestampLabel === 'string' && raw.timestampLabel ? raw.timestampLabel : formatTimestamp(startSec);
  const confidenceRaw = Number(raw.confidence ?? 0.85);
  const confidence = Number.isFinite(confidenceRaw) ? Math.min(1, Math.max(0, confidenceRaw)) : 0.85;

  const base: Record<string, unknown> = {
    ...raw,
    id,
    lens,
    startSec,
    endSec,
    timestampLabel,
    confidence,
    title: typeof raw.title === 'string' && raw.title ? raw.title : `Cue Card #${idx + 1}`,
  };

  if (lens === 'travel') {
    const rawStatus = String(raw.status ?? 'UNVERIFIED').toUpperCase();
    base.status = rawStatus === 'OPEN_NOW' || rawStatus === 'CLOSED' ? rawStatus : 'UNVERIFIED';
    base.placeName = typeof raw.placeName === 'string' && raw.placeName ? raw.placeName : base.title;
    base.lat = Number.isFinite(Number(raw.lat)) ? Number(raw.lat) : 12.9716;
    base.lng = Number.isFinite(Number(raw.lng)) ? Number(raw.lng) : 77.5946;
    base.stopOrder = Math.max(1, Math.round(Number(raw.stopOrder ?? idx + 1) || idx + 1));
    if (raw.rating !== undefined) {
      const ratingNum = Number(raw.rating);
      if (Number.isFinite(ratingNum)) base.rating = Math.min(5, Math.max(0, ratingNum));
      else delete base.rating;
    }
    if (raw.driveMinutes !== undefined) {
      const dm = Number(raw.driveMinutes);
      if (Number.isFinite(dm) && dm >= 0) base.driveMinutes = dm;
      else delete base.driveMinutes;
    }
  } else if (lens === 'kitchen') {
    base.dishName = typeof raw.dishName === 'string' && raw.dishName ? raw.dishName : base.title;
    base.servings = Math.max(1, Math.round(Number(raw.servings ?? 2) || 2));
    const rawIngs = Array.isArray(raw.ingredients) ? raw.ingredients : [];
    base.ingredients = rawIngs
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, iIdx) => ({
        id: typeof item.id === 'string' && item.id ? item.id : `${id}-ing-${iIdx + 1}`,
        name: typeof item.name === 'string' && item.name ? item.name : 'Ingredient',
        quantity: typeof item.quantity === 'string' && item.quantity ? item.quantity : 'to taste',
        aisle: typeof item.aisle === 'string' && item.aisle ? item.aisle : 'Pantry',
      }));
    const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
    base.steps = rawSteps.map((s) => String(s ?? '').trim()).filter(Boolean);
    if (raw.timerSeconds !== undefined) {
      const ts = Math.round(Number(raw.timerSeconds));
      if (Number.isFinite(ts) && ts > 0) base.timerSeconds = ts;
      else delete base.timerSeconds;
    }
  } else if (lens === 'receipt') {
    const rawVerdict = String(raw.verdict ?? 'NUANCED').toUpperCase();
    base.verdict =
      rawVerdict === 'VERIFIED' || rawVerdict === 'DISPUTED' || rawVerdict === 'NUANCED'
        ? rawVerdict
        : 'NUANCED';
    base.claim = typeof raw.claim === 'string' && raw.claim ? raw.claim : String(base.title);
    base.summary =
      typeof raw.summary === 'string' && raw.summary
        ? raw.summary
        : typeof raw.subtitle === 'string' && raw.subtitle
          ? raw.subtitle
          : String(base.claim);
    const rawSources = Array.isArray(raw.sources) ? raw.sources : [];
    const validSources = rawSources
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s) => {
        let url = typeof s.url === 'string' ? s.url.trim() : '';
        try {
          new URL(url);
        } catch {
          url = videoUrl;
        }
        return {
          title: typeof s.title === 'string' && s.title ? s.title : 'Reference Source',
          publisher: typeof s.publisher === 'string' && s.publisher ? s.publisher : 'Web Grounding',
          url,
        };
      });
    base.sources =
      validSources.length > 0
        ? validSources
        : [{ title: 'Google Search Grounding Reference', publisher: 'Web Grounding', url: videoUrl }];
  }

  return base;
}

function parseGeminiTimelinePayload(
  rawText: string,
  videoId: string,
  videoUrl: string,
  started: number,
  analysisMethod: 'summary' | 'transcript' | 'video_ocr',
  defaults?: {
    videoTitle?: string;
    channelName?: string;
    durationSec?: number;
    videoSummary?: string;
  },
): CueTimeline {
  const parsedRaw = GeminiRawOutputSchema.parse(extractJsonFromGeminiText(rawText));

  const validCards: CueCard[] = [];
  for (let idx = 0; idx < parsedRaw.cards.length; idx += 1) {
    const candidate = normalizeGeminiCard(parsedRaw.cards[idx], idx, videoUrl);
    const checked = CueCardSchema.safeParse(candidate);
    if (checked.success) {
      validCards.push(checked.data);
    } else {
      console.warn('[cuecard-gemini] Dropped invalid card:', checked.error.issues, candidate);
    }
  }

  return {
    videoId,
    videoUrl,
    videoTitle: defaults?.videoTitle ?? parsedRaw.videoTitle,
    channelName: defaults?.channelName ?? parsedRaw.channelName,
    durationSec: defaults?.durationSec ?? parsedRaw.durationSec,
    mode: 'live',
    analysisMethod,
    videoSummary: defaults?.videoSummary,
    cacheHit: false,
    latencyMs: Math.max(1, Math.round(performance.now() - started)),
    generatedAt: new Date().toISOString(),
    cards: validCards,
  };
}

async function callGeminiRest(
  config: AppConfig,
  payload: Record<string, unknown>,
  timeoutMs: number,
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API failed (${response.status}): ${errText.slice(0, 300)}`);
  }

  const json = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  return json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
}

export function parseSummaryBlock(
  rawText: string,
  videoId: string,
): { videoTitle: string; channelName: string; durationSec: number; summary: string } {
  const titleMatch = rawText.match(/^TITLE:\s*(.+)$/im);
  const channelMatch = rawText.match(/^CHANNEL:\s*(.+)$/im);
  const durationMatch = rawText.match(/^DURATION_SEC:\s*(\d+)/im);
  const summaryIdx = rawText.search(/^SUMMARY:\s*/im);
  const summaryBody =
    summaryIdx >= 0 ? rawText.slice(summaryIdx).replace(/^SUMMARY:\s*/im, '').trim() : rawText.trim();

  return {
    videoTitle: titleMatch?.[1]?.trim() || `YouTube Video (${videoId})`,
    channelName: channelMatch?.[1]?.trim() || 'YouTube Creator',
    durationSec: Math.max(1, Number(durationMatch?.[1] ?? 300) || 300),
    summary: summaryBody || rawText.trim() || `Summary for ${toCanonicalYouTubeUrl(videoId)}`,
  };
}

/**
 * Step 1: Asks Gemini directly for a concise timestamped plain-text summary of the YouTube video
 * (~10s with LOW thinking + MEDIA_RESOLUTION_LOW).
 */
export interface AnalysisWindow {
  startSec: number;
  endSec: number;
}

function mmss(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export async function summarizeYouTubeWithGemini(
  videoId: string,
  config: AppConfig,
  window?: AnalysisWindow,
): Promise<{ videoTitle: string; channelName: string; durationSec: number; summary: string }> {
  const videoUrl = toCanonicalYouTubeUrl(videoId);
  const rawText = await callGeminiRest(
    config,
    {
      contents: [
        {
          role: 'user',
          parts: [
            {
              fileData: {
                fileUri: videoUrl,
                mimeType: 'video/*',
              },
              ...(window
                ? {
                    videoMetadata: {
                      startOffset: `${window.startSec}s`,
                      endOffset: `${window.endSec}s`,
                    },
                  }
                : {}),
            },
            {
              text: `${
                window
                  ? `Only the segment ${mmss(window.startSec)}–${mmss(window.endSec)} of the video is provided. Use ABSOLUTE video timestamps (e.g. a moment 10s into the segment is [${mmss(window.startSec + 10)}]) and ignore anything outside the segment.\n`
                  : ''
              }Summarize this YouTube video (${videoUrl}) concisely using this exact plain-text header format:
TITLE: <video title>
CHANNEL: <channel name>
DURATION_SEC: <integer seconds>
SUMMARY:
<bulleted summary with [MM:SS] timestamps covering every place/cafe/landmark visited, every recipe dish + exact ingredients/quantities/steps/timers, and every verifiable factual claim or statistic>`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        mediaResolution: 'MEDIA_RESOLUTION_LOW',
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    },
    45_000,
  );

  return parseSummaryBlock(rawText, videoId);
}

/**
 * Step 2: Uses the Gemini-generated video summary as input to build structured Cue Cards (~4-5s).
 */
export async function extractCardsFromSummary(
  videoId: string,
  summaryData: { videoTitle: string; channelName: string; durationSec: number; summary: string },
  config: AppConfig,
  started: number,
): Promise<CueTimeline> {
  const videoUrl = toCanonicalYouTubeUrl(videoId);
  const rawText = await callGeminiRest(
    config,
    {
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Build all Travel, Kitchen, and Claim-Receipt Cue Cards using this video summary as your input (${videoUrl}).
Title: ${summaryData.videoTitle}
Channel: ${summaryData.channelName}
Duration: ${summaryData.durationSec}s

Gemini Video Summary:
${summaryData.summary}

Return strict JSON only.`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        thinkingConfig: { thinkingLevel: 'LOW' },
        responseMimeType: 'application/json',
      },
    },
    30_000,
  );

  return parseGeminiTimelinePayload(rawText || '{}', videoId, videoUrl, started, 'summary', {
    videoTitle: summaryData.videoTitle,
    channelName: summaryData.channelName,
    durationSec: summaryData.durationSec,
    videoSummary: summaryData.summary,
  });
}

/**
 * Summary-First Pipeline:
 * 1) Ask Gemini for a concise timestamped video summary (without transcript scraping)
 * 2) Use that summary as input to generate grounded Travel, Kitchen & Receipt Cue Cards.
 */
export async function runSummaryFirstGeminiExtractor(
  videoId: string,
  config: AppConfig,
  window?: AnalysisWindow,
  opts: { preferVideo?: boolean } = {},
): Promise<CueTimeline> {
  const started = performance.now();

  // First fetch: captions + transcript + description (text-only, fast and cheap).
  // Video input is only used as the deep pass, or when no usable text exists.
  if (!opts.preferVideo) {
    const ctx = await fetchYouTubeContext(videoId);
    if (ctx) {
      const lines = window
        ? ctx.transcriptLines.filter((l) => l.startSec >= window.startSec && l.startSec < window.endSec)
        : ctx.transcriptLines;
      if (lines.length > 0) {
        const timeline = await runFastTranscriptExtractor({ ...ctx, transcriptLines: lines }, config, window);
        return applyWindow(timeline, window);
      }
    }
  }

  const summaryData = await summarizeYouTubeWithGemini(videoId, config, window);
  const timeline = await extractCardsFromSummary(videoId, summaryData, config, started);
  return applyWindow(timeline, window);
}

/** Keep only cards overlapping the analyzed slice; times remain absolute video seconds. */
function applyWindow(timeline: CueTimeline, window?: AnalysisWindow): CueTimeline {
  if (!window) return timeline;
  timeline.window = window;
  timeline.durationSec = Math.max(timeline.durationSec, window.endSec);
  timeline.cards = timeline.cards.filter(
    (c) => c.endSec >= window.startSec && c.startSec <= window.endSec,
  );
  return timeline;
}

/**
 * Fast-Path (Legacy Transcript Helper): Kept for transcript-based extraction if explicitly invoked.
 */
export async function runFastTranscriptExtractor(
  ctx: YouTubeContext,
  config: AppConfig,
  window?: AnalysisWindow,
): Promise<CueTimeline> {
  const started = performance.now();
  const videoUrl = toCanonicalYouTubeUrl(ctx.videoId);
  const rawText = await callGeminiRest(
    config,
    {
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `${
                window
                  ? `Only the segment ${mmss(window.startSec)}–${mmss(window.endSec)} is provided (transcript lines are already limited to it). Use ABSOLUTE video seconds for startSec/endSec and ignore anything outside the segment.\n`
                  : ''
              }Extract all Travel, Kitchen, and Claim-Receipt Cue Cards with accurate [startSec, endSec] windows from this YouTube video's metadata and timed transcript (${videoUrl}). Return strict JSON only.\n\n${formatContextPrompt(ctx)}`,
            },
          ],
        },
      ],
      tools: [{ googleSearch: {} }],
      generationConfig: {
        temperature: 0.2,
        thinkingConfig: {
          thinkingLevel: 'LOW',
        },
      },
    },
    30_000,
  );

  return parseGeminiTimelinePayload(rawText || '{}', ctx.videoId, videoUrl, started, 'transcript', {
    videoTitle: ctx.videoTitle,
    channelName: ctx.channelName,
    durationSec: ctx.durationSec,
  });
}

/**
 * Deep Video OCR Pass: Calls Gemini's native video + Google Search Grounding endpoint.
 */
export async function runLiveGeminiExtractor(videoId: string, config: AppConfig): Promise<CueTimeline> {
  const started = performance.now();
  const videoUrl = toCanonicalYouTubeUrl(videoId);
  const rawText = await callGeminiRest(
    config,
    {
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              fileData: {
                fileUri: videoUrl,
                mimeType: 'video/*',
              },
            },
            {
              text: `Extract all Travel, Kitchen, and Claim-Receipt Cue Cards with accurate [startSec, endSec] windows for ${videoUrl}. Return strict JSON only.`,
            },
          ],
        },
      ],
      tools: [{ googleSearch: {} }],
      generationConfig: {
        temperature: 0.2,
        mediaResolution: 'MEDIA_RESOLUTION_LOW',
        thinkingConfig: {
          thinkingLevel: 'LOW',
        },
      },
    },
    60_000,
  );

  return parseGeminiTimelinePayload(rawText || '{}', videoId, videoUrl, started, 'video_ocr');
}
