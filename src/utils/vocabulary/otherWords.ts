import type { Flashcard } from '../../data/flashcards';
import { englishMeaning } from './meaningChoices';
import { extractSearchVariants } from './wordForms';

// Gloss words that say nothing about the meaning itself.
const FILLER = new Set([
  'a', 'an', 'the', 'of', 'to', 'for', 'in', 'on', 'at', 'by', 'with', 'from', 'as', 'and', 'or', 'be', 'is',
  'sb', 'sth', 'someone', 'something', 'one', 'used', 'measure', 'word', 'classifier', 'particle', 'etc',
]);

/** The content words of an English gloss, lower case ("plate of" → plate). */
export function meaningWords(gloss: string | undefined): string[] {
  return (gloss ?? '').toLowerCase().match(/[a-z]+/g)?.filter((word) => !FILLER.has(word)) ?? [];
}

/** plate ~ plates, perform ~ performance, ball ~ basketball; two-letter words must match exactly. */
function sameRoot(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 3 && (long.startsWith(short) || long.endsWith(short));
}

interface LongerWord { glosses: string[][]; keepsMeaning: boolean }

/**
 * Finds the longer course words that hold a one-character word but mean something else: 鍵盤
 * "keyboard" and 碗盤 "dishes" hold 盤 "plate of", 水果 "fruit" holds 水 "water". A sentence that
 * uses the character only inside them shows the other word. A longer word still counts as the
 * character's own use when its gloss shares a word with the character's (盤子 "plate"), or when
 * it's a separable verb (讀書, 做飯) or a set phrase (語言交換), whose parts keep their meaning.
 * Words of two or more characters are never checked: inside a longer word they nearly always
 * keep their meaning (生活 in 生活費), so only a single character can be told apart this way.
 */
export function createOtherWordFinder(vocab: readonly Flashcard[]): (forms: readonly string[], meaning: string | undefined) => string[] {
  const byChar = new Map<string, Map<string, LongerWord>>();
  for (const entry of vocab) {
    const keepsMeaning = entry.pos === 'Ph' || /-sep/.test(entry.pos ?? '');
    const gloss = meaningWords(englishMeaning(entry));
    const variants = new Set<string>();
    for (const form of [entry.front, entry.traditional, entry.simplified]) {
      if (form) for (const variant of extractSearchVariants(form.trim())) variants.add(variant);
    }
    for (const variant of variants) {
      if (Array.from(variant).length < 2) continue;
      for (const char of new Set(variant)) {
        let words = byChar.get(char);
        if (!words) byChar.set(char, words = new Map());
        const word = words.get(variant);
        if (word) {
          word.glosses.push(gloss);
          word.keepsMeaning ||= keepsMeaning;
        } else words.set(variant, { glosses: [gloss], keepsMeaning });
      }
    }
  }

  return (forms, meaning) => {
    const own = new Set(forms);
    const target = meaningWords(meaning);
    if (target.length === 0) return [];
    const found: string[] = [];
    for (const form of own) {
      if (Array.from(form).length !== 1) continue;
      for (const [word, { glosses, keepsMeaning }] of byChar.get(form) ?? []) {
        if (own.has(word) || keepsMeaning) continue;
        const related = glosses.some((gloss) => gloss.some((a) => target.some((b) => sameRoot(a, b))));
        if (!related) found.push(word);
      }
    }
    return found;
  };
}
