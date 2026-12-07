import { memo } from 'react';
import { ActionButton, AppIcon } from '../../../lib/widgets';
import { DAILY_REVIEW_WORDS, EXTRA_REVIEW_WORDS } from '../../../utils/srs/reviewSession';
import type { ReviewOverview } from '../../../utils/srs/reviewOverview';

interface ReviewHubCardProps {
  overview: ReviewOverview;
  /** Words the extra round ("Review N more") can ask after today's review; previews leave it out and use the due count. */
  extraCount?: number;
  onStartReview: () => void;
  onStartMoreReview: () => void;
  onNavigateToPath: () => void;
}

const calendarIcon = new URL('../../../assets/icons/cube/schedule.svg', import.meta.url).href;

/** Daily review uses the existing SRS queue, independently of the selected folder. */
export const ReviewHubCard = memo(function ReviewHubCard({ overview, extraCount, onStartReview, onStartMoreReview, onNavigateToPath }: ReviewHubCardProps) {
  const { knownTotal, dueCount, stages, dailyCompleted = false } = overview;
  const extraDueCount = extraCount ?? dueCount;
  const hasWords = knownTotal > 0 || stages.started > 0;
  const sessionBatchSize = overview.dailyCount ?? Math.min(dueCount, DAILY_REVIEW_WORDS);

  return (
    <section aria-label="Daily review" data-tone="review" className="min-w-0 rounded-feature border-2 border-b-[length:var(--depth-md)] border-ui-border bg-brand-primary-soft p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <img src={calendarIcon} alt="" aria-hidden="true" className="h-10 w-10 shrink-0 object-contain" />
        <div className="min-w-0">
          <h2 className="text-lg font-black leading-tight text-ui-ink-strong">Daily review</h2>
          <p className="text-[13px] font-extrabold text-ui-muted-strong">
            {dailyCompleted ? 'Today’s review complete' : dueCount > 0
              ? `${sessionBatchSize} ${sessionBatchSize === 1 ? 'word' : 'words'} · about ${overview.dailyMinutes ?? 2} min`
              : hasWords ? 'You’re caught up!' : 'No words to review yet'}
          </p>
        </div>
      </div>
      <div>
        {dueCount > 0 && !dailyCompleted ? (
          <div className="mt-4">
            <ActionButton fullWidth onClick={onStartReview} className="normal-case tracking-normal">
              Review words
              <AppIcon name="forward" size={18} />
            </ActionButton>
          </div>
        ) : dailyCompleted && extraDueCount > 0 ? (
          <div className="mt-4">
            <ActionButton variant="secondary" fullWidth onClick={onStartMoreReview} className="normal-case tracking-normal">
              Review {Math.min(EXTRA_REVIEW_WORDS, extraDueCount)} more
            </ActionButton>
          </div>
        ) : !hasWords && !dailyCompleted ? (
          <div className="mt-4">
            <ActionButton fullWidth onClick={onNavigateToPath} className="normal-case tracking-normal">
              Explore lessons
            </ActionButton>
          </div>
        ) : null}
      </div>
    </section>
  );
});
