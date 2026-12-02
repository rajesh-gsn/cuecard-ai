import type { ReactNode } from 'react';
import type { Lens } from '@cuecard/shared';

export const SUIT_BY_LENS: Record<Lens, { glyph: string; name: string; cls: string }> = {
  travel: { glyph: '♠', name: 'Spades', cls: 'suit-spade' },
  kitchen: { glyph: '♥', name: 'Hearts', cls: 'suit-heart' },
  receipt: { glyph: '♦', name: 'Diamonds', cls: 'suit-diamond' },
};

interface PlayingCardProps {
  lens: Lens;
  /** Timestamp label shown as the card "rank" in the corner index (e.g. 04:12). */
  rank: string;
  isActive: boolean;
  flipped: boolean;
  /** Stagger index for the deal-in animation. */
  dealIndex?: number;
  front: ReactNode;
  back: ReactNode;
}

function CornerIndex({ rank, glyph, mirrored }: { rank: string; glyph: string; mirrored?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`pc-index ${mirrored ? 'pc-index-mirrored' : ''}`}
    >
      <span className="pc-rank">{rank}</span>
      <span className="pc-pip">{glyph}</span>
    </div>
  );
}

/**
 * Playing-card container shared by all lenses: ivory paper, double border, corner indices
 * (timestamp = rank, lens = suit) and the 3D flip between the front and the detail face.
 * The inactive face stays non-interactive and height-clamped so the stack stays compact.
 */
export function PlayingCard({ lens, rank, isActive, flipped, dealIndex = 0, front, back }: PlayingCardProps) {
  const suit = SUIT_BY_LENS[lens];

  const face = (content: ReactNode, isBack: boolean) => {
    const hidden = isBack ? !flipped : flipped;
    return (
      <article
        aria-hidden={hidden}
        className={`cue-face pc-face pc-paper ${suit.cls} ${isBack ? 'cue-face-back' : ''} col-start-1 row-start-1 ${
          isActive ? 'is-active' : ''
        } ${hidden ? 'pointer-events-none max-h-[168px] overflow-hidden' : ''}`}
      >
        <div className="pc-inner">
          <div className="pc-rail">
            <CornerIndex rank={rank} glyph={suit.glyph} />
            <CornerIndex rank={rank} glyph={suit.glyph} mirrored />
          </div>
          <div className="pc-body">{content}</div>
        </div>
      </article>
    );
  };

  return (
    <div className="cue-perspective pc-deal" style={{ animationDelay: `${Math.min(dealIndex, 8) * 70}ms` }}>
      <div className={`cue-flip-inner grid grid-cols-1 grid-rows-1 ${flipped ? 'is-flipped' : ''}`}>
        {face(front, false)}
        {face(back, true)}
      </div>
    </div>
  );
}
