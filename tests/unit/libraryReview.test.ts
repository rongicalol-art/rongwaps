import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReviewHubCard } from '../../src/screens/library/components/ReviewHubCard';

test('daily review offers due failed words even before the first word is learned', () => {
  const html = renderToStaticMarkup(createElement(ReviewHubCard, {
    overview: { dueCount: 1, knownTotal: 0, stages: { learning: 0, solid: 0, started: 1 } },
    onStartReview() {},
    onStartMoreReview() {},
    onNavigateToPath() {},
  }));
  assert.match(html, /Review words/);
  assert.doesNotMatch(html, /Explore lessons/);
});

test('after today\'s review, "Review N more" counts only words whose cards still exist', () => {
  const overview = { dueCount: 6, dailyCompleted: true, knownTotal: 20, stages: { learning: 12, solid: 8, started: 0 } };
  const card = (extraCount: number) => renderToStaticMarkup(createElement(ReviewHubCard, {
    overview, extraCount, onStartReview() {}, onStartMoreReview() {}, onNavigateToPath() {},
  }));
  // Six review records are due, but their cards were all deleted: no button that would open an empty round.
  assert.doesNotMatch(card(0), /<button/);
  assert.match(card(3), /Review 3 more/);
});
