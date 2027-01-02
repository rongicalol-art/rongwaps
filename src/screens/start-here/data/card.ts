import type { Clip, StageCard } from './types';
import { WORDS, type StartHereWord, type WordKey } from './words';

export function wordOf(key: string | undefined): StartHereWord | undefined {
  return key && key in WORDS ? WORDS[key as WordKey] : undefined;
}

/** A card with what it takes from its word filled in. */
export interface FullCard extends StageCard { hanzi: string; pinyin: string; meaning: string; clips: Clip[] }

export function fullCard(card: StageCard): FullCard {
  const word = wordOf(card.word);
  const play = card.play ?? card.word;
  return {
    ...card,
    hanzi: card.hanzi ?? word?.hanzi ?? '',
    pinyin: card.pinyin ?? word?.pinyin ?? '',
    meaning: card.meaning ?? word?.meaning ?? '',
    clips: play === undefined ? [] : Array.isArray(play) ? play : [play],
  };
}

/** "xièxie" in its beats, one per character: every syllable holds exactly one run of vowels. */
export function splitSyllables(pinyin: string): string[] {
  const plain = pinyin.normalize('NFD').replace(/[\u0300\u0301\u0304\u030c]/g, '').normalize('NFC');
  const parts: string[] = [];
  const shape = /[\s'’]*((?:[zcs]h?|[bpmfdtnlgkhjqxryw])?[aeiouü]+(?:ng(?![aeiouü])|n(?![aeiouü])|r(?![aeiouü]))?)/giy;
  for (let match = shape.exec(plain); match; match = shape.exec(plain)) {
    const start = match.index + match[0].length - match[1].length;
    parts.push(pinyin.normalize('NFC').slice(start, start + match[1].length));
  }
  return parts;
}
