import type { HelpLanguage } from './helpText';

/**
 * The few words an exercise says in one line with its explanation ("Not there. …"), in every help language, so a
 * line is never half English. Buttons, titles and menus stay English.
 */
const PHRASES = {
  'Tap the word in the wrong place.': { id: 'Ketuk kata yang letaknya salah.', vi: 'Chạm vào từ đứng sai chỗ.' },
  'Tap the wrong word.': { id: 'Ketuk kata yang salah.', vi: 'Chạm vào từ dùng sai.' },
  'Tap the word that doesn’t belong.': { id: 'Ketuk kata yang seharusnya tidak ada.', vi: 'Chạm vào từ bị thừa.' },
  'Yes, that one. Where should it go?': { id: 'Ya, yang itu. Seharusnya diletakkan di mana?', vi: 'Đúng từ đó rồi. Nó phải đứng ở đâu?' },
  'Yes, that one. What should it be?': { id: 'Ya, yang itu. Seharusnya kata apa?', vi: 'Đúng từ đó rồi. Phải thay bằng từ nào?' },
  'Now tap a gap.': { id: 'Sekarang ketuk salah satu tempat kosong.', vi: 'Giờ hãy chạm vào một chỗ trống.' },
  'Now pick a word below.': { id: 'Sekarang pilih salah satu kata di bawah.', vi: 'Giờ hãy chọn một từ bên dưới.' },
  'is fine there.': { id: 'sudah benar di situ.', vi: 'ở đó thì đúng rồi.' },
  'Try another word.': { id: 'Coba kata lain.', vi: 'Thử từ khác nhé.' },
  'Not there.': { id: 'Bukan di situ.', vi: 'Không phải chỗ đó.' },
  'Right.': { id: 'Benar.', vi: 'Đúng rồi.' },
} as const satisfies Record<string, Record<Exclude<HelpLanguage, 'en'>, string>>;

export type HelpPhrase = keyof typeof PHRASES;

export const phraseIn = (language: HelpLanguage) => (phrase: HelpPhrase): string => (language === 'en' ? phrase : PHRASES[phrase][language]);
