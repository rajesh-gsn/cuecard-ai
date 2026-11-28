import { formatTimestamp } from '@cuecard/shared';

export interface YouTubeContext {
  videoId: string;
  videoTitle: string;
  channelName: string;
  durationSec: number;
  description: string;
  transcriptLines: Array<{ startSec: number; text: string }>;
  hasRichText: boolean;
}

interface InnerTubePlayerResponse {
  videoDetails?: {
    title?: string;
    author?: string;
    lengthSeconds?: string;
    shortDescription?: string;
  };
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: Array<{
        baseUrl?: string;
        languageCode?: string;
        kind?: string;
      }>;
    };
  };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseYouTubeTimedTextXml(xml: string): Array<{ startSec: number; text: string }> {
  const lines: Array<{ startSec: number; text: string }> = [];

  // Format 3: <p t="163520" d="5730">...</p> (t in milliseconds)
  const pRegex = /<p\b[^>]*\bt="(\d+)"[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(xml)) !== null) {
    const startSec = Math.floor(Number(match[1]) / 1000);
    const stripped = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' '));
    if (stripped) {
      lines.push({ startSec, text: stripped });
    }
  }
  if (lines.length > 0) return lines;

  // Legacy format: <text start="12.34" dur="3.2">...</text> (start in seconds)
  const textRegex = /<text\b[^>]*\bstart="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/gi;
  while ((match = textRegex.exec(xml)) !== null) {
    const startSec = Math.floor(Number(match[1]));
    const stripped = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' '));
    if (stripped) {
      lines.push({ startSec, text: stripped });
    }
  }
  return lines;
}

function pickBestCaptionTrack(
  tracks: NonNullable<
    NonNullable<InnerTubePlayerResponse['captions']>['playerCaptionsTracklistRenderer']
  >['captionTracks'],
) {
  if (!tracks || tracks.length === 0) return null;
  const manualEn = tracks.find((t) => t.languageCode?.startsWith('en') && t.kind !== 'asr');
  if (manualEn) return manualEn;
  const anyEn = tracks.find((t) => t.languageCode?.startsWith('en'));
  if (anyEn) return anyEn;
  const manualAny = tracks.find((t) => t.kind !== 'asr');
  return manualAny ?? tracks[0];
}

/**
 * Fetches YouTube title, channel, duration, description, and timed transcript
 * via YouTube's InnerTube Android endpoint (~300-600ms) to power 2-4s CueCard extraction.
 */
export async function fetchYouTubeContext(videoId: string): Promise<YouTubeContext | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'com.google.android.youtube/20.10.38 (Linux; U; Android 14)',
      },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
          },
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const data = (await res.json()) as InnerTubePlayerResponse;
    const vd = data.videoDetails;
    if (!vd?.title) return null;

    const description = (vd.shortDescription ?? '').trim();
    const durationSec = Math.max(1, Number(vd.lengthSeconds ?? 300) || 300);

    let transcriptLines: Array<{ startSec: number; text: string }> = [];
    const bestTrack = pickBestCaptionTrack(data.captions?.playerCaptionsTracklistRenderer?.captionTracks);
    if (bestTrack?.baseUrl) {
      try {
        const capRes = await fetch(bestTrack.baseUrl, { signal: controller.signal });
        if (capRes.ok) {
          const xml = await capRes.text();
          transcriptLines = parseYouTubeTimedTextXml(xml);
        }
      } catch {
        // Non-fatal: rich description may still suffice
      }
    }

    const totalTranscriptChars = transcriptLines.reduce((acc, l) => acc + l.text.length, 0);
    const hasRichText = totalTranscriptChars >= 80 || description.length >= 160;

    return {
      videoId,
      videoTitle: vd.title,
      channelName: vd.author ?? 'YouTube Creator',
      durationSec,
      description,
      transcriptLines,
      hasRichText,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function formatContextPrompt(ctx: YouTubeContext): string {
  const descTrimmed = ctx.description.slice(0, 6000);
  const transcriptText = ctx.transcriptLines
    .map((l) => `[${formatTimestamp(l.startSec)}] ${l.text}`)
    .join('\n')
    .slice(0, 12000);

  return [
    `Title: ${ctx.videoTitle}`,
    `Channel: ${ctx.channelName}`,
    `Duration: ${ctx.durationSec}s`,
    '',
    'Video Description & Chapters:',
    descTrimmed || '(none)',
    '',
    'Timed Transcript:',
    transcriptText || '(no spoken transcript available — rely on description/title)',
  ].join('\n');
}
