import { useMemo, useRef } from 'react';
import type { SessionNextStep } from '../../../features/practice';
import { useExtraReviewCount } from '../../../hooks/useDailyReview';
import { useAppStore } from '../../../store/useAppStore';
import { reviewMinutes } from '../../../utils/srs/reviewSession';

/** The end screen's next step after a review: up to 10 more due words, while some are still waiting. */
export function useReviewNextStep(enabled: boolean, onMore: () => void): SessionNextStep | null {
  const count = useExtraReviewCount(enabled);
  const onMoreRef = useRef(onMore);
  onMoreRef.current = onMore;

  return useMemo(() => {
    if (count === 0) return null;
    const minutes = reviewMinutes(count, useAppStore.getState().reviewEvents);
    return { icon: 'dailyReview', title: `Review ${count} more`, line: `About ${minutes} min`, onSelect: () => onMoreRef.current() };
  }, [count]);
}
