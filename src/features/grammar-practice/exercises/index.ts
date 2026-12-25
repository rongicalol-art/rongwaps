import type { ComponentType } from 'react';
import type { PracticeItem, PracticeKind } from '../../../types/models';
import type { PracticeExerciseProps } from '../practiceTypes';
import { ReplyPickExercise } from './ReplyPickExercise';
import { ChatBuildExercise } from './ChatBuildExercise';
import { ListenBuildExercise } from './ListenBuildExercise';
import { ListenPickExercise } from './ListenPickExercise';
import { MatchPairsExercise } from './MatchPairsExercise';
import { OrderBuildExercise } from './OrderBuildExercise';
import { SameMeaningExercise } from './SameMeaningExercise';
import { SlotBuildExercise } from './SlotBuildExercise';
import { SlotReelsExercise } from './SlotReelsExercise';
import { SortGroupsExercise } from './SortGroupsExercise';
import { StoryOrderExercise } from './StoryOrderExercise';

/**
 * One component per exercise kind shown one at a time. A new kind = its item type in `src/types/grammarPractice.ts`,
 * its check in `utils/grammar/` (`grammarPracticeCheck`, `…Sequence` or `…Picks`), a component here,
 * its structural rules in `validateGrammarPractice.ts`, and a UI Preview entry. `fix` lives on the exercise page only.
 */
export const PRACTICE_EXERCISES: { [K in Exclude<PracticeKind, 'fix'>]: ComponentType<PracticeExerciseProps<Extract<PracticeItem, { kind: K }>>> } = {
  'reply-pick': ReplyPickExercise,
  'slot-build': SlotBuildExercise,
  'slot-reels': SlotReelsExercise,
  'chat-build': ChatBuildExercise,
  'order-build': OrderBuildExercise,
  'listen-build': ListenBuildExercise,
  'listen-pick': ListenPickExercise,
  'same-meaning': SameMeaningExercise,
  'match-pairs': MatchPairsExercise,
  'sort-groups': SortGroupsExercise,
  'story-order': StoryOrderExercise,
};
