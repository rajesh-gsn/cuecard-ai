import type { AskCitation, AskResponse, CueCard, CueTimeline } from '@cuecard/shared';
import type { AppConfig } from '../config.js';

function toCitation(card: CueCard): AskCitation {
  return {
    cardId: card.id,
    title: card.title,
    lens: card.lens,
    timestampLabel: card.timestampLabel,
    startSec: card.startSec,
  };
}

/**
 * Grounded Q&A over extracted Cue Cards (works offline/demo with zero keys).
 */
export function answerFromTimeline(timeline: CueTimeline, question: string): AskResponse {
  const q = question.toLowerCase().trim();
  const travel = timeline.cards.filter((c) => c.lens === 'travel');
  const kitchen = timeline.cards.filter((c) => c.lens === 'kitchen');
  const receipt = timeline.cards.filter((c) => c.lens === 'receipt');

  if (/\b(open|closed|hype|visit|place|cafe|restaurant|route|stop|map|drive)\b/.test(q) && travel.length > 0) {
    const openStops = travel.filter((c) => c.status === 'OPEN_NOW');
    const closedStops = travel.filter((c) => c.status === 'CLOSED');
    const parts: string[] = [];
    if (openStops.length > 0) {
      parts.push(
        `Open verified stops: ${openStops
          .map((s) => `${s.placeName} (${s.rating ? `★${s.rating}, ` : ''}${s.driveMinutes ?? '?'}m drive @ ${s.timestampLabel})`)
          .join('; ')}.`,
      );
    }
    if (closedStops.length > 0) {
      parts.push(
        `Hype Filter flagged as closed: ${closedStops.map((s) => `${s.placeName} @ ${s.timestampLabel}`).join('; ')}.`,
      );
    }
    return {
      answer: parts.join(' ') || `Found ${travel.length} travel stop(s) in this video.`,
      mode: 'demo',
      citations: travel.map(toCitation),
    };
  }

  if (/\b(cook|recipe|ingredient|grocery|kitchen|dish|timer|serving|prep|masala)\b/.test(q) && kitchen.length > 0) {
    const lines = kitchen.map((k) => {
      const mins = k.timerSeconds ? ` with a ${Math.round(k.timerSeconds / 60)}m timer` : '';
      const items = k.ingredients.map((i) => `${i.name} (${i.quantity})`).join(', ');
      return `${k.dishName} (${k.servings} servings${mins} @ ${k.timestampLabel}): ${items}.`;
    });
    return {
      answer: lines.join(' '),
      mode: 'demo',
      citations: kitchen.map(toCitation),
    };
  }

  if (/\b(claim|fact|verify|verified|disputed|nuanced|receipt|true|false|source|rbi)\b/.test(q) && receipt.length > 0) {
    const lines = receipt.map(
      (r) => `[${r.verdict}] ${r.title} (@ ${r.timestampLabel}): ${r.summary}`,
    );
    return {
      answer: lines.join(' '),
      mode: 'demo',
      citations: receipt.map(toCitation),
    };
  }

  // Keyword match across all cards
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
  const scored = timeline.cards
    .map((card) => {
      const hay = JSON.stringify(card).toLowerCase();
      const hits = tokens.reduce((acc, tok) => (hay.includes(tok) ? acc + 1 : acc), 0);
      return { card, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  if (scored.length > 0) {
    const top = scored.slice(0, 3).map((s) => s.card);
    return {
      answer: top.map((c) => `• [${c.timestampLabel}] ${c.title}: ${c.subtitle ?? ''}`).join('\n'),
      mode: 'demo',
      citations: top.map(toCitation),
    };
  }

  return {
    answer: `"${timeline.videoTitle}" has ${travel.length} Travel, ${kitchen.length} Kitchen, and ${receipt.length} Fact-Check Receipt card(s). Tap any timestamp chip below to jump straight to that moment.`,
    mode: 'demo',
    citations: timeline.cards.slice(0, 3).map(toCitation),
  };
}

/**
 * Uses Gemini + Search Grounding when GEMINI_API_KEY is available, falling back cleanly to timeline Q&A.
 */
export async function askCueCard(
  timeline: CueTimeline,
  question: string,
  config: AppConfig,
): Promise<AskResponse> {
  if (config.effectiveMode !== 'live') {
    return answerFromTimeline(timeline, question);
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: 'You are CueCard AI ("Ask CueCard"). Answer concisely in 2-3 sentences using the provided video Cue Cards and Google Search grounding when helpful.',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Video: ${timeline.videoTitle} (${timeline.videoUrl})\n${
                  timeline.videoSummary ? `Gemini Video Summary:\n${timeline.videoSummary}\n\n` : ''
                }Extracted Cue Cards:\n${JSON.stringify(timeline.cards)}\n\nUser Question: ${question}`,
              },
            ],
          },
        ],
        tools: [{ googleSearch: {} }],
        generationConfig: { temperature: 0.2 },
      }),
    });

    if (!res.ok) {
      return answerFromTimeline(timeline, question);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const answer = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    if (!answer) {
      return answerFromTimeline(timeline, question);
    }

    const fallback = answerFromTimeline(timeline, question);
    return {
      answer,
      mode: 'live',
      citations: fallback.citations,
    };
  } catch {
    return answerFromTimeline(timeline, question);
  }
}
