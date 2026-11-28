import type { ReactNode } from 'react';

interface FlippableCueCardProps {
  flipped: boolean;
  borderClass: string;
  front: ReactNode;
  back: ReactNode;
}

/**
 * Shared 3D flip card container for all CueCard lenses.
 * Keeps the inactive face non-interactive and height-clamped so front cards stay compact
 * while flipped back faces expand to show full checklists, maps, and citations.
 */
export function FlippableCueCard({ flipped, borderClass, front, back }: FlippableCueCardProps) {
  return (
    <div className="cue-perspective">
      <div className={`cue-flip-inner grid grid-cols-1 grid-rows-1 ${flipped ? 'is-flipped' : ''}`}>
        <article
          aria-hidden={flipped}
          className={`cue-face col-start-1 row-start-1 rounded-2xl border p-3.5 transition-colors ${borderClass} ${
            flipped ? 'pointer-events-none max-h-[168px] overflow-hidden' : ''
          }`}
        >
          {front}
        </article>

        <article
          aria-hidden={!flipped}
          className={`cue-face cue-face-back col-start-1 row-start-1 rounded-2xl border p-3.5 transition-colors ${borderClass} ${
            !flipped ? 'pointer-events-none max-h-[168px] overflow-hidden' : ''
          }`}
        >
          {back}
        </article>
      </div>
    </div>
  );
}
