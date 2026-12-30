import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import indonesian from '../../src/data/interface/id.json';
import { say, setInterfaceTable } from '../../src/utils/interfaceText';

/**
 * What a learner wrote (a folder name, a card's meaning, a person's name) is shown as written in every app language.
 * The interface translator would otherwise run its sentence patterns over it: a folder "Play guitar" came out as
 * "Putar guitar" for Indonesian learners. `translate="no"` on the element that shows it keeps it. Meanings of book
 * cards are put into the learner's language when their pack loads, so they need the translator just as little.
 */
test('without the mark, the interface patterns would change what a learner wrote', () => {
  setInterfaceTable(indonesian, 'id');
  try {
    assert.equal(say('Play guitar'), 'Putar guitar');
  } finally {
    setInterfaceTable(null);
  }
});

/** Each file, and the text in it that shows something a learner wrote or a card's meaning. */
const SHOWN: Array<[file: string, shown: string]> = [
  ['src/features/flashcards/components/FlashcardBackFace.tsx', '{readingsInText(primaryMeaning)}'],
  ['src/features/flashcards/components/FlashcardBackFace.tsx', '{readingsInText(sense)}'],
  ['src/screens/quiz/QuizChoices.tsx', '{choiceText(optionValue)}'],
  ['src/screens/quiz/QuizChoices.tsx', '{readingsInText((simpleDefinitions && currentCard.simple)'],
  ['src/screens/quiz/formats/PinyinType.tsx', '{readingsInText((simpleDefinitions && card.simple)'],
  ['src/features/character-memory-hooks/hookText.tsx', '{renderEmphasis(segment.text)}'],
  ['src/features/character-memory-hooks/hookText.tsx', '{segment.label}'],
  ['src/features/character-memory-hooks/hookText.tsx', '{segment.word}'],
  ['src/screens/quiz/formats/PickOne.tsx', '{readingsInText((simpleDefinitions && card.simple)'],
  ['src/screens/quiz/formats/PickOne.tsx', "{choice === 'hanzi' ? option.front"],
  ['src/screens/quiz/formats/WordBuild.tsx', '{readingsInText((simpleDefinitions && card.simple)'],
  ['src/screens/quiz/formats/PairMatch.tsx', '{readingsInText((simpleDefinitions && meaning.simple)'],
  ['src/screens/quiz/QuizWordPop.tsx', '{readingsInText(shown.word.simple ?? shown.word.meaning)}'],
  ['src/features/practice/components/FeedbackBottomBar.tsx', '{readingsInText(word.simple ?? word.meaning)}'],
  ['src/features/practice/components/FeedbackBottomBar.tsx', '{readingsInText(missed.simple ?? missed.meaning)}'],
  ['src/features/practice/components/MissedWordsSheet.tsx', '{readingsInText(getCardMeaning(card, simpleDefinitions))}'],
  ['src/app/components/WordReportDrawer.tsx', '{readingsInText(card.back)}'],
  ['src/screens/library/components/LibraryRecentChips.tsx', "readingsInText(item.meaning.split(';')[0])"],
  ['src/screens/library/components/FolderItem.tsx', '{title}'],
  ['src/features/library/components/SaveWordModal.tsx', '{title}'],
  ['src/lib/widgets/StickyWorkspaceHeader.tsx', '{title}'],
  ['src/screens/join-folder/JoinFolderScreen.tsx', '{folder.name}'],
  ['src/screens/library/DeleteFolderModal.tsx', '{deleteFolderTarget.name}'],
  ['src/screens/add-card/AddCardScreen.tsx', '{folderName}'],
  ['src/screens/library/components/FolderShareDrawer.tsx', '{name}</span>{member.user_id'],
  ['src/features/social/components/ChatList.tsx', '{name}</span>'],
  ['src/features/social/components/ChallengeResult.tsx', '{link.name}</span>'],
  ['src/features/social/components/RoomWindow.tsx', '{player.name}</span></Drawer.Title>'],
];

test('learner-written text and card meanings are never put through the interface translator', () => {
  for (const [file, shown] of SHOWN) {
    const source = readFileSync(file, 'utf8');
    const at = source.indexOf(shown);
    assert.ok(at >= 0, `${file}: "${shown}" not found; update this test`);
    // The element that holds it: the last tag opened before it.
    const before = source.slice(0, at);
    const opening = before.slice(Math.max(...[...before.matchAll(/<[a-z][\w.]*[\s>]/g)].map((tag) => tag.index)));
    assert.match(opening, /\btranslate=/, `${file}: ${shown}`);
  }
});
