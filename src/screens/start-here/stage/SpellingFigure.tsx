import { AppIcon } from '../../../lib/widgets';
import type { SpellingRow } from '../data/types';

/** How a sound is written when its spelling changes. Every row is a key: tap it to hear that nothing else changed. */
export function SpellingFigure({ rows, onPlay }: { rows: readonly SpellingRow[]; onPlay: (row: SpellingRow) => void }) {
  return (
    <div className="flex w-full max-w-sm flex-col gap-4 md:max-w-md">
      {rows.map((row) => (
        <button key={row.to} type="button" onClick={() => onPlay(row)} aria-label={`${row.from}: ${row.to}`}
          className="tactile grid h-20 w-full grid-cols-[1fr_auto_1fr] items-center rounded-control border-2 border-ui-border bg-ui-surface text-4xl font-extrabold leading-none text-ui-ink-strong hover:bg-ui-hover focus-ring md:h-24 md:text-5xl">
          <span className="whitespace-nowrap">
            {row.from.split(' + ').map((piece, index, pieces) => (
              <span key={piece}>{index > 0 && <span className="px-2 text-ui-muted">+</span>}<span translate="no" className={index < pieces.length - 1 ? 'sh-ini' : 'sh-fin'}>{piece}</span></span>
            ))}
          </span>
          <AppIcon name="forward" size={24} className="text-ui-muted" />
          <span translate="no">{row.to}</span>
        </button>
      ))}
    </div>
  );
}
