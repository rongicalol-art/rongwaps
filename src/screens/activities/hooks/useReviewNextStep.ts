import { useMemo, useRef } from 'react';
import type { SessionNextStep } from '../../../features/practice';
import { useAppStore } from '../../../store/useAppStore';
import { EXTRA_REVIEW_WORDS, extraReviewIds, reviewMinutes } from '../../../utils/srs/reviewSession';

/** The end screen's next step after a review: up to 10 more due words, while some are still waiting. */
export function useReviewNextStep(enabled: boolean, onMore: () => void): SessionNextStep | null {
  const srsData = useAppStore((state) => (enabled ? state.srsData : null));
  const plan = useAppStore((state) => (enabled ? state.dailyReviewPlan : null));
  const onMoreRef = useRef(onMore);
  onMoreRef.current = onMore;

  return useMemo(() => {
    if (!srsData) return null;
    const count = Math.min(EXTRA_REVIEW_WORDS, extraReviewIds(srsData, plan).length);
    if (count === 0) return null;
    const minutes = reviewMinutes(count, useAppStore.getState().reviewEvents);
    return { icon: 'dailyReview', title: `Review ${count} more`, line: `About ${minutes} min`, onSelect: () => onMoreRef.current() };
  }, [plan, srsData]);
}
