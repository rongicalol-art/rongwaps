import type { Choice, StartHereLesson } from './types';

const AOE: Choice[] = [{ label: 'a' }, { label: 'o' }, { label: 'e' }];
const PUFF: Choice[] = [{ label: 'Puff', icon: 'puff' }, { label: 'No puff', icon: 'noPuff' }];
const ENDINGS: Choice[] = [{ label: '-n' }, { label: '-ng' }];
const FRONT_OR_UP: Choice[] = [{ label: 'At the teeth' }, { label: 'Lifted' }];

export const CHAPTER_2: StartHereLesson[] = [
  {
    id: 5, chapter: 2, title: 'Six vowels', glyph: 'a o e',
    steps: [
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'a' }, { sound: 'o' }, { sound: 'e' }],
        beats: [
          { say: '_a_: open wide, tongue low.', on: 0 },
          { say: '_o_: make your lips round.', on: 1 },
          { say: '_e_: keep your tongue there, and relax your lips.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Which vowel do you hear?', columns: 3, choices: AOE,
        items: [
          { word: 'ta', answer: 0 }, { word: 'he', answer: 2 }, { pinyin: 'bō', play: 'bo1', answer: 1 },
          { word: 'cha', answer: 0 }, { pinyin: 'pō', play: 'po1', answer: 1 }, { pinyin: 'gē', play: 'ge1', answer: 2 },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'i' }, { sound: 'u' }, { sound: 'ü' }],
        beats: [
          { say: '_i_: smile, with your tongue high.', on: 0 },
          { say: '_u_: small round lips, tongue pulled back.', on: 1 },
          { say: '_ü_ is new. Say i, then round only your lips.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Which vowel do you hear?', columns: 3, choices: [{ label: 'i' }, { label: 'u' }, { label: 'ü' }],
        items: [
          { word: 'nv', answer: 2 }, { pinyin: 'bù', play: 'bu4', answer: 1 }, { word: 'ni', answer: 0 },
        ],
      },
      {
        k: 'spelling',
        rows: [{ from: 'i', to: 'yi', word: 'yi1' }, { from: 'u', to: 'wu', word: 'wu1' }, { from: 'ü', to: 'yu', word: 'yu1' }],
        beats: [{ say: 'Standing alone, they get a new spelling. Same sound.' }],
      },
      {
        k: 'round', ask: 'Which one do you hear?', columns: 3,
        choices: [{ label: 'yi' }, { label: 'wu' }, { label: 'yu' }],
        items: [
          { pinyin: 'yú', play: 'yu2', answer: 2, versions: ['yi2', 'wu2', 'yu2'] },
          { pinyin: 'wú', play: 'wu2', answer: 1, versions: ['yi2', 'wu2', 'yu2'] },
          { pinyin: 'yì', play: 'yi4', answer: 0, versions: ['yi4', 'wu4', 'yu4'] },
          { pinyin: 'yù', play: 'yu4', answer: 2, versions: ['yi4', 'wu4', 'yu4'] },
        ],
      },
      { k: 'read', say: 'Say it out loud, then check.', words: ['ta', 'he', 'ni'] },
    ],
  },
  {
    id: 6, chapter: 2, title: 'A puff of air', glyph: 'b p',
    steps: [
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'b' }, { sound: 'p' }],
        beats: [
          { say: 'Hand in front of your mouth. _b_: almost no air.', on: 0 },
          { say: '_p_: the same lips, with a puff. Feel it?', on: 1 },
          { say: 'Is there no puff in your own _p_? Then use it for _b_.', on: 0 },
        ],
      },
      {
        k: 'round', ask: 'How does it start?', columns: 2, choices: PUFF,
        items: [
          { word: 'pengyou', answer: 0, versions: ['peng2', 'beng2'] },
          { word: 'bukeqi', answer: 1, versions: ['pu2', 'bu2'] },
          { pinyin: 'pà', play: 'pa4', answer: 0, versions: ['pa4', 'ba4'] },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'd' }, { sound: 't' }],
        beats: [
          { say: 'Tongue tip up. _d_ has no puff.', on: 0 },
          { say: 'The same place, with a puff: _t_.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'How does it start?', columns: 2, choices: PUFF,
        items: [
          { word: 'dajia', answer: 1, versions: ['ta4', 'da4'] },
          { word: 'ta', answer: 0, versions: ['ta1', 'da1'] },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'g' }, { sound: 'k' }],
        beats: [
          { say: 'Now the back of your tongue. _g_ has no puff.', on: 0 },
          { say: 'And with a puff: _k_.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'How does it start?', columns: 2, choices: PUFF,
        items: [
          { word: 'keai', answer: 0, versions: ['ke3', 'ge3'] },
          { word: 'guo', answer: 1 },
          { pinyin: 'gē', play: 'ge1', answer: 1, versions: ['ke1', 'ge1'] },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'm' }, { sound: 'f' }, { sound: 'n' }, { sound: 'l' }, { sound: 'h' }],
        beats: [
          { say: 'These you already know. Tap each one and copy it.', on: 0 },
          { say: 'Only _h_ is rougher. Breathe out from the back.', on: 4 },
        ],
      },
      {
        k: 'round', ask: 'Which one do you hear?', columns: 2,
        items: [
          { pinyin: 'nà', play: 'na4', answer: 0, choices: [{ label: 'nà' }, { label: 'là' }], versions: ['na4', 'la4'] },
          { pinyin: 'hā', play: 'ha1', answer: 1, choices: [{ label: 'fā' }, { label: 'hā' }], versions: ['fa1', 'ha1'] },
        ],
      },
      { k: 'read', say: 'Say it out loud, then check.', words: ['ta', 'keai', 'bukeqi'] },
    ],
  },
  {
    id: 7, chapter: 2, title: 'Glide and hum', glyph: 'ao ang',
    steps: [
      {
        k: 'show', figure: 'word',
        cards: [
          { word: 'ai', pieces: { ini: '', fin: 'ai', tone: 4 } },
          { word: 'shei', pieces: { ini: 'sh', fin: 'ei', tone: 2 } },
          { word: 'hao', pieces: { ini: 'h', fin: 'ao', tone: 3 } },
          { word: 'kou', pieces: { ini: 'k', fin: 'ou', tone: 3 } },
        ],
        beats: [
          { say: 'Some finals _glide_: two vowels in one beat.', on: 0, look: 'fin' },
          { say: 'Slide straight through. Tap each one and copy it.', on: 2, look: 'fin' },
        ],
      },
      {
        k: 'round', ask: 'Which final do you hear?', columns: 3,
        items: [
          { word: 'hao', answer: 0, choices: [{ label: 'ao' }, { label: 'ou' }, { label: 'ai' }] },
          { word: 'ai', answer: 2, choices: [{ label: 'ei' }, { label: 'ao' }, { label: 'ai' }] },
          { word: 'kou', answer: 1, choices: [{ label: 'ao' }, { label: 'ou' }, { label: 'ei' }] },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: '-n' }, { sound: '-ng' }],
        beats: [
          { say: '_-n_: end with the tip up, and hum through your nose.', on: 0 },
          { say: '_-ng_: the same hum, but lift the back of your tongue.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'How does it end?', columns: 2, choices: ENDINGS,
        items: [
          { pinyin: 'bāng', play: 'bang1', answer: 1, versions: ['ban1', 'bang1'] },
          { pinyin: 'bān', play: 'ban1', answer: 0, versions: ['ban1', 'bang1'] },
          { word: 'hen', answer: 0 },
          { pinyin: 'dāng', play: 'dang1', answer: 1, versions: ['dan1', 'dang1'] },
          { pinyin: 'gēng', play: 'geng1', answer: 1, versions: ['gen1', 'geng1'] },
        ],
      },
      {
        k: 'show', figure: 'word', cards: [{ hanzi: '同', pinyin: 'tóng', meaning: 'same', play: 'tong2', pieces: { ini: 't', fin: 'ong', tone: 2 } }],
        beats: [{ say: '_ong_: round your lips, then hum.', on: 0, look: 'fin' }],
      },
      {
        k: 'round', ask: 'Which final do you hear?', columns: 3,
        items: [
          { hanzi: '同', pinyin: 'tóng', meaning: 'same', play: 'tong2', answer: 2, choices: [{ label: 'ou' }, { label: 'ang' }, { label: 'ong' }] },
          { pinyin: 'máng', play: 'mang2', answer: 0, choices: [{ label: 'ang' }, { label: 'an' }, { label: 'ong' }] },
          { word: 'hen', answer: 1, choices: [{ label: 'ei' }, { label: 'en' }, { label: 'an' }] },
        ],
      },
      { k: 'read', say: 'Say it out loud, then check.', words: ['hao', 'hen', 'ai'] },
    ],
  },
  {
    id: 8, chapter: 2, title: 'Tongue tip up', glyph: 'zh ch',
    steps: [
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 's' }, { sound: 'z' }, { sound: 'c' }],
        beats: [
          { say: 'Tongue tip at your top teeth, and hiss: _s_.', on: 0 },
          { say: 'Tap there first, no puff: _z_. Like the end of “cats”.', on: 1 },
          { say: 'Tap with a strong puff: _c_. Never like “k”.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Which one do you hear?', columns: 3, choices: [{ label: 'sì' }, { label: 'zì' }, { label: 'cì' }],
        items: [
          { pinyin: 'cì', play: 'ci4', answer: 2, versions: ['si4', 'zi4', 'ci4'] },
          { pinyin: 'sì', play: 'si4', answer: 0, versions: ['si4', 'zi4', 'ci4'] },
          { pinyin: 'zì', play: 'zi4', answer: 1, versions: ['si4', 'zi4', 'ci4'] },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'sh' }, { sound: 'zh' }, { sound: 'ch' }],
        beats: [
          { say: 'Now lift the tip and pull it back a little: _sh_.', on: 0 },
          { say: 'Tap there: _zh_. Two letters, one sound.', on: 1 },
          { say: 'With a puff: _ch_.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Where is the tongue tip?', columns: 2, choices: FRONT_OR_UP,
        items: [
          { word: 'shi', answer: 1, versions: ['si4', 'shi4'] },
          { pinyin: 'sì', play: 'si4', answer: 0, versions: ['si4', 'shi4'] },
          { pinyin: 'zhì', play: 'zhi4', answer: 1, versions: ['zi4', 'zhi4'] },
          { word: 'chi', answer: 1, versions: ['ci1', 'chi1'] },
          { pinyin: 'cì', play: 'ci4', answer: 0, versions: ['ci4', 'chi4'] },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'sh' }, { sound: 'r' }],
        beats: [{ say: 'Like sh, but with your voice: _r_. Do not roll it.', on: 1 }],
      },
      {
        k: 'show', figure: 'word',
        cards: [
          { word: 'chi', pieces: { ini: 'ch', fin: 'i', tone: 1 } },
          { word: 'shi', pieces: { ini: 'sh', fin: 'i', tone: 4 } },
          { hanzi: '字', pinyin: 'zì', meaning: 'character', play: 'zi4', pieces: { ini: 'z', fin: 'i', tone: 4 } },
        ],
        beats: [
          { say: 'After z c s zh ch sh r, _i_ is not “ee”.', on: 0, look: 'fin' },
          { say: 'Keep your tongue still and let your voice buzz.', on: 1, look: 'fin' },
        ],
      },
      { k: 'read', say: 'Say it out loud, then check.', words: ['shi', 'ren', 'cha', 'chi'] },
    ],
  },
  {
    id: 9, chapter: 2, title: 'Tongue tip down', glyph: 'j q x',
    steps: [
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'x' }, { sound: 'j' }, { sound: 'q' }],
        beats: [
          { say: 'Tip down, behind your bottom teeth. Smile and hiss: _x_.', on: 0 },
          { say: 'The middle of your tongue touches the roof, no puff: _j_.', on: 1 },
          { say: 'The same, with a strong puff: _q_.', on: 2 },
        ],
      },
      {
        k: 'round', ask: 'Which one do you hear?', columns: 3, choices: [{ label: 'xī' }, { label: 'jī' }, { label: 'qī' }],
        items: [
          { pinyin: 'qī', play: 'qi1', answer: 2, versions: ['xi1', 'ji1', 'qi1'] },
          { pinyin: 'xī', play: 'xi1', answer: 0, versions: ['xi1', 'ji1', 'qi1'] },
          { pinyin: 'jī', play: 'ji1', answer: 1, versions: ['xi1', 'ji1', 'qi1'] },
        ],
      },
      {
        k: 'show', figure: 'mouth', cards: [{ sound: 'sh' }, { sound: 'x' }],
        beats: [
          { say: 'Compare them. _sh_: the tip is up.', on: 0 },
          { say: '_x_: the tip is down, and you smile.', on: 1 },
        ],
      },
      {
        k: 'round', ask: 'Which one do you hear?', columns: 3,
        items: [
          { pinyin: 'xī', play: 'xi1', answer: 2, choices: [{ label: 'sī' }, { label: 'shī' }, { label: 'xī' }], versions: ['si1', 'shi1', 'xi1'] },
          { pinyin: 'shī', play: 'shi1', answer: 1, choices: [{ label: 'sī' }, { label: 'shī' }, { label: 'xī' }], versions: ['si1', 'shi1', 'xi1'] },
          { pinyin: 'jì', play: 'ji4', answer: 0, choices: [{ label: 'jì' }, { label: 'zhì' }, { label: 'zì' }], versions: ['ji4', 'zhi4', 'zi4'] },
          { pinyin: 'chì', play: 'chi4', answer: 1, choices: [{ label: 'qì' }, { label: 'chì' }, { label: 'cì' }], versions: ['qi4', 'chi4', 'ci4'] },
          { pinyin: 'qì', play: 'qi4', answer: 0, choices: [{ label: 'qì' }, { label: 'chì' }, { label: 'cì' }], versions: ['qi4', 'chi4', 'ci4'] },
        ],
      },
      {
        k: 'spelling',
        rows: [{ from: 'j + ü', to: 'ju', word: 'ju4' }, { from: 'q + ü', to: 'qu', word: 'qu4' }, { from: 'x + ü', to: 'xu', word: 'xu1' }],
        beats: [{ say: 'After j, q and x, the letter _u_ is always _ü_. The dots just drop.' }],
      },
      { k: 'read', say: 'Say it out loud, then check.', words: ['xin', 'shi', 'xing', 'chi'] },
    ],
  },
  {
    id: 10, chapter: 2, title: 'Read any pinyin', glyph: 'yao',
    steps: [
      {
        k: 'show', figure: 'word',
        cards: [
          { word: 'jiao', pieces: { ini: 'j', fin: 'iao', tone: 4 } },
          { word: 'guo', pieces: { ini: 'g', fin: 'uo', tone: 2 } },
          { word: 'shui', pieces: { ini: 'sh', fin: 'ui', tone: 3 } },
        ],
        beats: [
          { say: 'Some finals start with a quick _i_ or _u_.', on: 0, look: 'fin' },
          { say: 'Slide through it fast. It is still one beat.', on: 1, look: 'fin' },
        ],
      },
      {
        k: 'build', say: 'Listen, then build it.', word: 'shui',
        syllable: { pieces: { ini: 'sh', fin: 'ui', tone: 3 }, ini: ['s', 'sh', 'x'], fin: ['uo', 'ui', 'ei'], tone: [2, 3, 4] },
      },
      {
        k: 'show', figure: 'word',
        cards: [
          { hanzi: '謝', pinyin: 'xiè', meaning: 'to thank', play: 'xie4', pieces: { ini: 'x', fin: 'ie', tone: 4 } },
          { hanzi: '學', pinyin: 'xué', meaning: 'to study', play: 'xue2', pieces: { ini: 'x', fin: 'ue', tone: 2 } },
          { hanzi: '先', pinyin: 'xiān', meaning: 'first', play: 'xian1', pieces: { ini: 'x', fin: 'ian', tone: 1 } },
        ],
        beats: [
          { say: 'Three surprises. _ie_: the e sounds like “yes”.', on: 0, look: 'fin' },
          { say: 'Here too. And this _u_ is really ü.', on: 1, look: 'fin' },
          { say: '_ian_ sounds like “yen”.', on: 2, look: 'fin' },
        ],
      },
      {
        k: 'round', ask: 'Which one do you hear?', columns: 3, choices: [{ label: 'xiē' }, { label: 'xuē' }, { label: 'xiān' }],
        items: [
          { pinyin: 'xuē', play: 'xue1', answer: 1, versions: ['xie1', 'xue1', 'xian1'] },
          { pinyin: 'xiān', play: 'xian1', answer: 2, versions: ['xie1', 'xue1', 'xian1'] },
          { pinyin: 'xiē', play: 'xie1', answer: 0, versions: ['xie1', 'xue1', 'xian1'] },
        ],
      },
      {
        k: 'spelling',
        rows: [{ from: 'iao', to: 'yao', word: 'yao4' }, { from: 'uo', to: 'wo', word: 'wo' }, { from: 'in', to: 'yin', word: 'yin4' }],
        beats: [
          { say: 'With no initial, _i_ turns into _y_, and _u_ into _w_.' },
          { say: 'Only _in_ and _ing_ keep their i. No new sounds here.' },
        ],
      },
      {
        k: 'chart',
        beats: [{ say: 'Starts go down the side, finals across the top. Tap a box.' }],
      },
      { k: 'read', say: 'Say each word first, then check.', words: ['guo', 'qingwen', 'xiexie', 'pengyou', 'shuiguo', 'xihuan'] },
    ],
  },
];
