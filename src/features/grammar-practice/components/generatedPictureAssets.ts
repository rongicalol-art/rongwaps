import type { PracticeScene } from '../../../types/models';
import scene0 from '../../../assets/images/grammar-practice/generated/l02-clock-ten-fifteen-v1.webp';
import scene1 from '../../../assets/images/grammar-practice/generated/l02-clock-ten-class-ends-v1.webp';
import scene2 from '../../../assets/images/grammar-practice/generated/l02-calendar-2019-05-16-v1.webp';
import scene3 from '../../../assets/images/grammar-practice/generated/l02-calendar-2019-05-19-v1.webp';
import scene4 from '../../../assets/images/grammar-practice/generated/l02-calendar-2019-12-07-v1.webp';
import scene5 from '../../../assets/images/grammar-practice/generated/l02-calendar-july-10-trip-v1.webp';
import scene6 from '../../../assets/images/grammar-practice/generated/l01-classmates-flags-v2.webp';
import art0 from '../../../assets/images/grammar-practice/generated/l04-pencil-v2.webp';
import art2 from '../../../assets/images/grammar-practice/generated/l04-exhausted-worker-v2.webp';
import art4 from '../../../assets/images/grammar-practice/generated/l04-fifteen-people-v1.webp';
import art5 from '../../../assets/images/grammar-practice/generated/l04-two-teas-180-v2.webp';
import art6 from '../../../assets/images/grammar-practice/generated/l04-jacket-2200-v2.webp';
import art7 from '../../../assets/images/grammar-practice/generated/l04-clock-eleven-ten-v1.webp';
import art8 from '../../../assets/images/grammar-practice/generated/l05-library-shared-v2.webp';
import art9 from '../../../assets/images/grammar-practice/generated/l05-bedroom-reading-shared-v2.webp';
import art10 from '../../../assets/images/grammar-practice/generated/l05-classroom-nine-generated-clock-v4.webp';
import art11 from '../../../assets/images/grammar-practice/generated/l05-two-pens-prices-v2.webp';
import art12 from '../../../assets/images/grammar-practice/generated/l05-hot-coffee-v2.webp';
import art13 from '../../../assets/images/grammar-practice/generated/l05-food-counter-v4.webp';
import art14 from '../../../assets/images/grammar-practice/generated/l05-book-on-table-v2.webp';
import art15 from '../../../assets/images/grammar-practice/generated/l05-brothers-beside-v3.webp';
import art16 from '../../../assets/images/grammar-practice/generated/l06-drinking-quantity-v3.webp';
import art17 from '../../../assets/images/grammar-practice/generated/l06-eating-quantity-v2.webp';
import art18 from '../../../assets/images/grammar-practice/generated/l06-restless-night-v1.webp';
import art19 from '../../../assets/images/grammar-practice/generated/l06-reading-menu-v2.webp';
import art20 from '../../../assets/images/grammar-practice/generated/l06-television-home-v2.webp';
import art21 from '../../../assets/images/grammar-practice/generated/l06-cinema-entrance-v4.webp';
import art22 from '../../../assets/images/grammar-practice/generated/l06-library-permission-v3.webp';
import art23 from '../../../assets/images/grammar-practice/generated/l07-usa-to-taiwan-v1.webp';
import art24 from '../../../assets/images/grammar-practice/generated/l07-home-to-school-v1.webp';
import art25 from '../../../assets/images/grammar-practice/generated/l07-restaurant-to-library-v1.webp';
import art26 from '../../../assets/images/grammar-practice/generated/l07-warmer-today-v2.webp';
import art27 from '../../../assets/images/grammar-practice/generated/l07-noodles-price-increase-v1.webp';
import art28 from '../../../assets/images/grammar-practice/generated/l07-basketball-tennis-v1.webp';
import art29 from '../../../assets/images/grammar-practice/generated/l08-april-visit-soon-v1.webp';
import art30 from '../../../assets/images/grammar-practice/generated/l08-break-soon-v1.webp';
import art31 from '../../../assets/images/grammar-practice/generated/l08-birthday-soon-v1.webp';
import art32 from '../../../assets/images/grammar-practice/generated/l09-l9g1-p1-choir-singing-v1.webp';
import art33 from '../../../assets/images/grammar-practice/generated/l09-l9g1-p2-japanese-fan-dance-v1.webp';
import art34 from '../../../assets/images/grammar-practice/generated/l09-l9g1-p3-child-drawing-v1.webp';
import art35 from '../../../assets/images/grammar-practice/generated/l09-l9g2-p1-restaurant-closed-dates-v1.webp';
import art36 from '../../../assets/images/grammar-practice/generated/l09-l9g2-p2-baseball-schedule-v1.webp';
import art37 from '../../../assets/images/grammar-practice/generated/l09-l9g2-p3-france-america-years-v1.webp';
import art38 from '../../../assets/images/grammar-practice/generated/l09-l9g3-p1-art-class-then-tennis-v1.webp';
import art39 from '../../../assets/images/grammar-practice/generated/l09-l9g3-p2-library-then-mountains-v1.webp';
import art40 from '../../../assets/images/grammar-practice/generated/l09-l9g3-p3-swim-then-dinner-v1.webp';
import art41 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p1-sore-throat-v2.webp';
import art42 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p2-crutches-cast-v1.webp';
import art43 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p3-coffee-cup-two-cookies-v2.webp';
import art44 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p4-car-borrow-request-v1.webp';
import art45 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p5-library-quiet-rule-v2.webp';
import art46 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p6-upstairs-table-downstairs-sleeping-v1.webp';
import art47 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p7-homework-at-2100-v1.webp';
import art48 from '../../../assets/images/grammar-practice/generated/l09-l9g4-p9-post-office-letter-v2.webp';
import art49 from '../../../assets/images/grammar-practice/generated/l9-l9g4-p8-empty-wallet-v1.webp';
import art50 from '../../../assets/images/grammar-practice/generated/l9-l9g5-p1-youmei-yuanzhen-dancing-v1.webp';
import art51 from '../../../assets/images/grammar-practice/generated/l9-l9g5-p2-tee-comparison-v1.webp';
import art52 from '../../../assets/images/grammar-practice/generated/l9-l9g5-p3-guoan-room-bigger-vs-zhongming-v1.webp';
import art53 from '../../../assets/images/grammar-practice/generated/l10-l10g1-p1-tea-and-cake-v1.webp';
import art54 from '../../../assets/images/grammar-practice/generated/l10-l10g1-p2-buy-bag-v1.webp';
import art55 from '../../../assets/images/grammar-practice/generated/l10-l10g1-p3-greet-teacher-v1.webp';
import art56 from '../../../assets/images/grammar-practice/generated/l10-l10g1-p4-fever-check-v1.webp';
import art57 from '../../../assets/images/grammar-practice/generated/l10-l10g2-p1-easy-reading-v1.webp';
import art58 from '../../../assets/images/grammar-practice/generated/l10-l10g2-p7-snacks-at-table-v1.webp';
import art59 from '../../../assets/images/grammar-practice/generated/l10-l10g4-p1-mrt-trip-v1.webp';
import art60 from '../../../assets/images/grammar-practice/generated/l10-l10g4-p2-sick-tonight-v1.webp';
import art61 from '../../../assets/images/grammar-practice/generated/l10-l10g4-p3-rain-forecast-v1.webp';
import art62 from '../../../assets/images/grammar-practice/generated/l11-l11g1-p1-movie-ticket-v1.webp';
import art63 from '../../../assets/images/grammar-practice/generated/l11-l11g1-p2-beef-noodle-one-bowl-v1.webp';
import art64 from '../../../assets/images/grammar-practice/generated/l11-l11g1-p4-sees-dog-v1.webp';
import art65 from '../../../assets/images/grammar-practice/generated/l11-l11g4-p1-wash-bowls-tomorrow-v1.webp';
import art66 from '../../../assets/images/grammar-practice/generated/l11-l11g4-p3-wait-for-quiet-cafe-v1.webp';
import art68 from '../../../assets/images/grammar-practice/generated/l11-l11g4-p5-family-dinner-after-dad-v1.webp';
import art69 from '../../../assets/images/grammar-practice/generated/l11-l11g5-p1-phone-girlfriend-v1.webp';
import art70 from '../../../assets/images/grammar-practice/generated/l11-l11g5-p2-clothes-for-children-v1.webp';
import art71 from '../../../assets/images/grammar-practice/generated/l12-l12g1-p2-phone-vs-letter-v1.webp';
import art72 from '../../../assets/images/grammar-practice/generated/l12-l12g1-p3-phone-calls-computer-work-v1.webp';
import art73 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p1-student-to-teacher-v1.webp';
import art74 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p10-brush-teeth-before-sleep-v1.webp';
import art75 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p11-graduation-to-doctor-v1.webp';
import art76 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p2-taiwan-to-us-work-v1.webp';
import art77 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p3-tea-to-coffee-v1.webp';
import art78 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p4-sick-to-exercise-v1.webp';
import art79 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p8-class-to-bikes-v1.webp';
import art80 from '../../../assets/images/grammar-practice/generated/l12-l12g2-p9-wash-hands-before-eating-v1.webp';
import art81 from '../../../assets/images/grammar-practice/generated/l13-car-window-view-v1.webp';
import art82 from '../../../assets/images/grammar-practice/generated/l13-school-post-office-cat-route-v1.webp';
import art83 from '../../../assets/images/grammar-practice/generated/l13-taipei101-bottom-view-v1.webp';
import art84 from '../../../assets/images/grammar-practice/generated/l14-computer-7-to-730-v1.webp';
import art85 from '../../../assets/images/grammar-practice/generated/l14-computer-9-to-9-v1.webp';
import art86 from '../../../assets/images/grammar-practice/generated/l14-cyclists-7-to-9-v1.webp';
import art87 from '../../../assets/images/grammar-practice/generated/l14-dance-8-to-9-v1.webp';
import art88 from '../../../assets/images/grammar-practice/generated/l14-drive-7-to-910-v1.webp';
import art89 from '../../../assets/images/grammar-practice/generated/l14-four-singers-v1.webp';
import art90 from '../../../assets/images/grammar-practice/generated/l14-reading-2-to-4-v1.webp';
import art91 from '../../../assets/images/grammar-practice/generated/l14-reading-with-adult-v1.webp';
import art92 from '../../../assets/images/grammar-practice/generated/l14-study-8-to-930-v1.webp';
import art93 from '../../../assets/images/grammar-practice/generated/l14-swim-6-to-8-v1.webp';
import art94 from '../../../assets/images/grammar-practice/generated/l14-taipei101-rain-v1.webp';
import art95 from '../../../assets/images/grammar-practice/generated/l14-write-hao-v1.webp';
import art96 from '../../../assets/images/grammar-practice/generated/l15-l15g1-p1-different-interests-v1.webp';
import art97 from '../../../assets/images/grammar-practice/generated/l15-l15g1-p2-yesterday-today-mood-v1.webp';
import art98 from '../../../assets/images/grammar-practice/generated/l15-l15g1-p3-sisters-same-speed-v1.webp';
import art99 from '../../../assets/images/grammar-practice/generated/l15-l15g2-p1-zhongming-watching-tv-v1.webp';
import art100 from '../../../assets/images/grammar-practice/generated/l15-l15g2-p2-guoan-cycling-fast-v1.webp';
import art101 from '../../../assets/images/grammar-practice/generated/l15-l15g2-p3-yiwen-music-coffee-v1.webp';
import art102 from '../../../assets/images/grammar-practice/generated/l01-busy-worker-v2.webp';
import art103 from '../../../assets/images/grammar-practice/generated/l01-tired-and-zhongming-v2.webp';
import art104 from '../../../assets/images/grammar-practice/generated/l01-youmei-japan-v1.webp';
import art105 from '../../../assets/images/grammar-practice/generated/l01-cute-girl-v2.webp';
import art106 from '../../../assets/images/grammar-practice/generated/l01-jiale-book-v2.webp';
import art107 from '../../../assets/images/grammar-practice/generated/l02-phone-v1.webp';
import art108 from '../../../assets/images/grammar-practice/generated/l02-hot-day-v1.webp';
import art109 from '../../../assets/images/grammar-practice/generated/l01-youmei-pretty-v2.webp';
import art110 from '../../../assets/images/grammar-practice/generated/l03-two-flowers-v2.webp';
import art111 from '../../../assets/images/grammar-practice/generated/l03-dad-book-v2.webp';
import art112 from '../../../assets/images/grammar-practice/generated/l03-cake-dream-v2.webp';
import art113 from '../../../assets/images/grammar-practice/generated/l03-gift-jiale-v2.webp';
import art114 from '../../../assets/images/grammar-practice/generated/l03-three-shirts-v2.webp';
import art115 from '../../../assets/images/grammar-practice/generated/l03-four-flowers-v2.webp';
import art116 from '../../../assets/images/grammar-practice/generated/l03-shop-things-v2.webp';
import art117 from '../../../assets/images/grammar-practice/generated/l03-big-small-gift-v2.webp';
import art118 from '../../../assets/images/grammar-practice/generated/l03-new-old-book-v2.webp';
import art119 from '../../../assets/images/grammar-practice/generated/l03-plain-fancy-cake-v2.webp';
import art120 from '../../../assets/images/grammar-practice/generated/l03-bitter-tea-v2.webp';
import art121 from '../../../assets/images/grammar-practice/generated/l04-shirt-too-small-v2.webp';
import art122 from '../../../assets/images/grammar-practice/generated/l04-baby-to-ten-v2.webp';
import art123 from '../../../assets/images/grammar-practice/generated/l04-pens-and-rose-v2.webp';
import art124 from '../../../assets/images/grammar-practice/generated/l10-glasses-fur-jacket-v2.webp';
import art125 from '../../../assets/images/grammar-practice/generated/l10-beef-noodles-v2.webp';
import art126 from '../../../assets/images/grammar-practice/generated/l11-hungry-then-milk-v2.webp';
import art127 from '../../../assets/images/grammar-practice/generated/l12-writes-chinese-not-english-v2.webp';
import art128 from '../../../assets/images/grammar-practice/generated/b2l01-girl-on-chair-v1.webp';
import art129 from '../../../assets/images/grammar-practice/generated/b2l01-students-shop-front-v1.webp';
import art130 from '../../../assets/images/grammar-practice/generated/b2l01-writing-phone-number-v1.webp';
import art131 from '../../../assets/images/grammar-practice/generated/b2l01-driving-music-v1.webp';
import art132 from '../../../assets/images/grammar-practice/generated/b2l01-eating-watching-tv-v1.webp';
import art133 from '../../../assets/images/grammar-practice/generated/b2l01-coffee-chat-v1.webp';
import art134 from '../../../assets/images/grammar-practice/generated/b2l11-living-room-v1.webp';
import art135 from '../../../assets/images/grammar-practice/generated/b2l11-street-shops-v1.webp';
import art136 from '../../../assets/images/grammar-practice/generated/b2l03-woman-going-in-v1.webp';
import art137 from '../../../assets/images/grammar-practice/generated/b2l03-mother-beckons-v1.webp';
import art138 from '../../../assets/images/grammar-practice/generated/b2l03-boy-runs-downstairs-v1.webp';
import art139 from '../../../assets/images/grammar-practice/generated/b2l03-man-leaves-shop-v1.webp';
import art140 from '../../../assets/images/grammar-practice/generated/b2l04-hot-day-v1.webp';
import art141 from '../../../assets/images/grammar-practice/generated/b2l04-expensive-shoes-v1.webp';
import art142 from '../../../assets/images/grammar-practice/generated/b2l04-tasty-drink-v1.webp';
import art143 from '../../../assets/images/grammar-practice/generated/b2l04-singer-v1.webp';
import art144 from '../../../assets/images/grammar-practice/generated/b2l04-boring-movie-v1.webp';
import art145 from '../../../assets/images/grammar-practice/generated/b2l04-basketball-shot-v1.webp';

/** Illustrations for a clock time, a calendar day or the book's people row, keyed by what they show (`sceneArtKey`). */
export const generatedSceneAssets: Record<string, { src: string; alt: string }> = {
  'moment:10:15': { src: scene0, alt: 'An alarm clock on a desk showing a quarter past ten.' },
  'moment:10:00': { src: scene1, alt: 'An alarm clock showing ten o’clock, a school bag beside it.' },
  'month:2019-5:16': { src: scene2, alt: 'A desk calendar for May 2019 with Thursday the 16th circled.' },
  'month:2019-5:19': { src: scene3, alt: 'A desk calendar for May 2019 with Sunday the 19th circled.' },
  'month:2019-12:7': { src: scene4, alt: 'A desk calendar for December 2019 with Saturday the 7th circled.' },
  'cast:38': { src: scene6, alt: 'The four classmates side by side, each holding a flag: Japan, Britain, the United States, Indonesia.' },
  'moment:7/10': { src: scene5, alt: 'A desk calendar page showing July 10, a packed suitcase beside it.' },
};

/** `moment:10:15`, `moment:7/10`, `month:2019-5:16` — the same picture serves every item that shows the same thing. */
export function sceneArtKey(scene: PracticeScene): string | null {
  if (scene.type === 'moment') {
    const { time, date } = scene.moment;
    return time ? `moment:${time}` : date ? `moment:${date.month}/${date.day}` : null;
  }
  if (scene.type === 'month') return `month:${scene.year}-${scene.month}:${scene.highlight.join(',')}`;
  if (scene.type === 'cast') return `cast:${scene.page}`;
  return null;
}

/** `207:0.16,0.222,0.235,0.142` for Book 1, `b2:38:…` for a later book: the printed page and the exact crop. */
export function pictureArtKey(scene: { book?: number; page: number; box: number[] }): string {
  return `${scene.book && scene.book !== 1 ? `b${scene.book}:` : ''}${scene.page}:${scene.box.join(',')}`;
}

/** Reviewed illustrations keyed by the exact source crop (`pictureArtKey`). */
export const generatedPictureAssets: Record<string, { src: string; caption?: string; alt?: string }> = {
  'b2:109:0.16,0.4125,0.205,0.153': { src: art140, alt: "A blazing sun; a man wipes the sweat from his face." },
  'b2:109:0.424,0.44,0.254,0.095': { src: art141, alt: "A pair of leather shoes on a display stand with a high price tag." },
  'b2:109:0.705,0.4175,0.132,0.148': { src: art142, alt: "A man happily drinking a cup of bubble tea." },
  'b2:110:0.125,0.4,0.245,0.16': { src: art143, alt: "A woman sings into a microphone while three listeners smile and clap." },
  'b2:110:0.392,0.4,0.24,0.16': { src: art144, alt: "In a cinema, a man and a woman are fast asleep in their seats." },
  'b2:110:0.655,0.4,0.225,0.165': { src: art145, alt: "A basketball player shoots and the ball drops through the hoop." },
  'b2:77:0.179,0.339,0.262,0.187': { src: art136, alt: "A woman outside a house walks in through the open front door." },
  'b2:77:0.584,0.372,0.268,0.156': { src: art137, alt: "A mother raises her hand and beckons a boy with a backpack toward her." },
  'b2:78:0.167,0.43,0.289,0.195': { src: art138, alt: "A boy with a backpack runs down the stairs from the second floor." },
  'b2:78:0.552,0.439,0.305,0.177': { src: art139, alt: "A man walks out of a convenience store toward the street." },
  'b2:251:0.174,0.285,0.56,0.285': { src: art134, alt: "A living room: two people sit on a sofa, a flower in a vase and two plates stand on the coffee table, four pictures hang on the wall, and a dog sleeps on the floor." },
  'b2:251:0.175,0.5815,0.528,0.305': { src: art135, alt: "A street with a convenience store, a restaurant and a bookstore: a scooter is parked in front of the convenience store, a car in front of the restaurant, and two students stand in front of the bookstore." },
  'b2:38:0.142,0.53,0.145,0.16': { src: art128, alt: "A little girl sitting on a wooden chair." },
  'b2:38:0.36,0.53,0.23,0.16': { src: art129, alt: "Two students standing in front of a convenience store." },
  'b2:38:0.672,0.535,0.205,0.158': { src: art130, alt: "A man writing the phone number 02-3000 on a sheet of paper." },
  'b2:39:0.148,0.8,0.22,0.142': { src: art131, alt: "A man driving a red car with music notes around him." },
  'b2:39:0.408,0.79,0.222,0.155': { src: art132, alt: "A boy eating from a bowl while watching television." },
  'b2:39:0.675,0.8,0.222,0.145': { src: art133, alt: "A man and a woman chatting over coffee at a café table." },
  '272:0.182,0.24,0.24,0.125': { src: art127, alt: "He writes 你好嗎 neatly, marked with a red circle; his English attempt is crossed out, marked with a red cross." },
  '228:0.714,0.648,0.1,0.076': { src: art125, alt: "A steaming bowl of beef noodle soup." },
  '228:0.37,0.641,0.112,0.085': { src: art124, alt: "A young man in stylish glasses and a fur-collar jacket." },
  '107:0.68,0.29,0.16,0.11': { src: art123, caption: "US$8.45", alt: "Three pens and a red rose with a price tag." },
  '107:0.455,0.312,0.18,0.088': { src: art122, caption: "2016.1.1 → 今天 2026.11.1", alt: "A newborn baby, then the same child at about ten." },
  '99:0.205,0.338,0.084,0.114': { src: art121, alt: "A boy in a T-shirt far too small for him." },
  '74:0.652,0.41,0.128,0.113': { src: art110, alt: "A woman holding one red rose in each hand." },
  '75:0.178,0.515,0.162,0.133': { src: art111, alt: "A father hands his son a book and pats his head." },
  '75:0.432,0.508,0.162,0.137': { src: art112, alt: "A young man daydreams of giving a girl a big cake." },
  '75:0.691,0.513,0.176,0.137': { src: art113, alt: "A young woman gives Jiale a wrapped book." },
  '82:0.202,0.246,0.162,0.064': { src: art114, alt: "Three T-shirts hanging on a rail." },
  '82:0.397,0.248,0.21,0.057': { src: art115, alt: "Four flowers in a row." },
  '82:0.659,0.22,0.202,0.095': { src: art116, alt: "A shirt, a pencil, a book, eggs, flowers and a cake on a shop table." },
  '84:0.173,0.252,0.166,0.072': { src: art117, alt: "A big gift and a small gift." },
  '84:0.411,0.262,0.185,0.098': { src: art118, alt: "A new book and an old, worn book." },
  '84:0.635,0.264,0.194,0.049': { src: art119, alt: "A plain cake and a decorated cake." },
  '85:0.609,0.392,0.275,0.103': { src: art120, alt: "Two people pull a face at a bowl of tea." },
  '39:0.211,0.685,0.106,0.1': { src: art109, alt: 'Youmei at her desk, chin in hand, smiling.' },
  '39:0.41,0.686,0.184,0.111': { src: art102, alt: 'A man at his desk, swamped with papers and a ringing phone.' },
  '45:0.656,0.15,0.186,0.1': { src: art102, alt: 'A man at his desk, swamped with papers and a ringing phone.' },
  '39:0.663,0.686,0.195,0.143': { src: art103, alt: 'A woman slumped in an armchair, worn out, while Zhongming smiles and waves.' },
  '38:0.172,0.694,0.14,0.162': { src: art104, alt: 'Youmei smiling with a small Japanese flag.' },
  '40:0.74,0.762,0.098,0.101': { src: art105, alt: 'A little girl in a pink dress smiling, hearts around her.' },
  '38:0.355,0.69,0.117,0.166': { src: art106, caption: '高家樂', alt: 'Gao Jiale smiling with a book in a classroom.' },
  '56:0.602,0.77,0.061,0.082': { src: art107, alt: 'A smartphone on a desk.' },
  '62:0.635,0.631,0.153,0.115': { src: art108, alt: 'A man wiping sweat on a blazing hot, sunny street.' },
  '96:0.62,0.78,0.085,0.05': { src: art0 },
  '99:0.406,0.35,0.164,0.1': { src: art2 },
  '106:0.164,0.251,0.223,0.094': { src: art4 },
  '106:0.457,0.255,0.204,0.074': { src: art5 },
  '106:0.703,0.252,0.16,0.101': { src: art6 },
  '107:0.251,0.297,0.14,0.107': { src: art7 },
  '116:0.193,0.675,0.149,0.107': { src: art8 },
  '125:0.72,0.235,0.151,0.128': { src: art8 },
  '116:0.426,0.673,0.152,0.111': { src: art9 },
  '125:0.529,0.233,0.151,0.109': { src: art9 },
  '116:0.655,0.672,0.19,0.112': { src: art10 },
  '118:0.22,0.548,0.132,0.093': { src: art11 },
  '118:0.433,0.551,0.125,0.089': { src: art12 },
  '118:0.618,0.548,0.174,0.101': { src: art13 },
  '125:0.178,0.262,0.125,0.073': { src: art14 },
  '125:0.36,0.24,0.114,0.118': { src: art15, caption: "左：哥哥 · 右：弟弟" },
  '137:0.622,0.213,0.215,0.091': { src: art16 },
  '137:0.628,0.326,0.217,0.089': { src: art17 },
  '138:0.647,0.281,0.205,0.145': { src: art18 },
  '147:0.191,0.474,0.158,0.132': { src: art19 },
  '147:0.439,0.475,0.147,0.136': { src: art20 },
  '147:0.662,0.47,0.209,0.152': { src: art21 },
  '148:0.691,0.58,0.193,0.1': { src: art22 },
  '163:0.173,0.332,0.296,0.1': { src: art23, caption: "左：美國 · 右：台灣" },
  '163:0.18,0.502,0.28,0.095': { src: art24, caption: "左：家 · 右：學校" },
  '163:0.176,0.677,0.23,0.084': { src: art25, caption: "左：餐廳 · 右：圖書館" },
  '166:0.252,0.258,0.211,0.119': { src: art26 },
  '166:0.615,0.243,0.219,0.145': { src: art27 },
  '171:0.211,0.713,0.275,0.15': { src: art28 },
  '195:0.193,0.676,0.293,0.136': { src: art29 },
  '196:0.202,0.148,0.287,0.121': { src: art30 },
  '196:0.2,0.344,0.275,0.123': { src: art31 },
  '206:0.155,0.378,0.22,0.135': { src: art32 },
  '206:0.412,0.38,0.23,0.13': { src: art33 },
  '206:0.675,0.38,0.19,0.13': { src: art34 },
  '207:0.16,0.222,0.235,0.142': { src: art35 },
  '207:0.393,0.222,0.255,0.142': { src: art36 },
  '207:0.643,0.222,0.24,0.16': { src: art37 },
  '208:0.14,0.51,0.215,0.095': { src: art38 },
  '208:0.36,0.51,0.27,0.098': { src: art39 },
  '208:0.65,0.51,0.22,0.098': { src: art40 },
  '213:0.2,0.465,0.16,0.112': { src: art41, alt: "A young man with a cold, in a scarf with hot tea, points at his mouth beside a crossed-out speech bubble: he has lost his voice." },
  '213:0.43,0.462,0.13,0.118': { src: art42 },
  '213:0.67,0.465,0.17,0.103': { src: art43 },
  '214:0.125,0.445,0.735,0.2': { src: art44 },
  '214:0.39,0.46,0.235,0.155': { src: art45, alt: "A quiet library: students reading at their tables while one girl hushes her friend." },
  '214:0.62,0.46,0.24,0.165': { src: art46 },
  '215:0.19,0.455,0.22,0.135': { src: art47 },
  '215:0.634,0.455,0.225,0.148': { src: art48 },
  '215:0.423,0.455,0.185,0.15': { src: art49 },
  '216:0.145,0.634,0.225,0.155': { src: art50, caption: "左：友美 · 右：元真" },
  '216:0.372,0.634,0.225,0.09': { src: art51 },
  '216:0.612,0.638,0.238,0.164': { src: art52, caption: "上：國安 · 下：中明" },
  '227:0.177,0.503,0.197,0.106': { src: art53 },
  '227:0.555,0.485,0.181,0.131': { src: art54 },
  '227:0.177,0.721,0.163,0.124': { src: art55 },
  '227:0.567,0.712,0.168,0.134': { src: art56 },
  '228:0.195,0.629,0.123,0.082': { src: art57 },
  '230:0.145,0.527,0.272,0.138': { src: art58 },
  '236:0.172,0.555,0.17,0.121': { src: art59 },
  '236:0.397,0.538,0.165,0.127': { src: art60 },
  '236:0.649,0.545,0.222,0.128': { src: art61 },
  '248:0.522,0.582,0.155,0.093': { src: art62 },
  '248:0.718,0.587,0.175,0.09': { src: art63 },
  '248:0.722,0.701,0.16,0.12': { src: art64 },
  '258:0.17,0.747,0.354,0.092': { src: art65 },
  '259:0.1,0.162,0.69,0.096': { src: art66 },
  '259:0.17,0.29,0.57,0.095': { src: art126, alt: "She skips breakfast, gets hungry later, then drinks a glass of milk." },
  '259:0.15,0.455,0.58,0.085': { src: art68 },
  '260:0.56,0.183,0.19,0.133': { src: art69 },
  '260:0.691,0.312,0.216,0.114': { src: art70 },
  '272:0.182,0.383,0.25,0.113': { src: art71 },
  '272:0.182,0.525,0.278,0.07': { src: art72 },
  '273:0.186,0.242,0.186,0.1': { src: art73 },
  '276:0.198,0.557,0.311,0.081': { src: art74 },
  '276:0.202,0.718,0.309,0.089': { src: art75 },
  '273:0.185,0.388,0.225,0.109': { src: art76 },
  '273:0.189,0.554,0.225,0.064': { src: art77 },
  '273:0.182,0.671,0.19,0.085': { src: art78 },
  '276:0.177,0.246,0.355,0.095': { src: art79 },
  '276:0.177,0.404,0.355,0.085': { src: art80 },
  '296:0.384,0.578,0.238,0.142': { src: art81 },
  '296:0.625,0.57,0.285,0.163': { src: art82 },
  '296:0.163,0.571,0.213,0.144': { src: art83 },
  '320:0.18,0.67,0.19,0.12': { src: art84 },
  '323:0.173,0.537,0.173,0.08': { src: art85 },
  '323:0.173,0.646,0.152,0.108': { src: art86 },
  '323:0.195,0.792,0.135,0.105': { src: art87 },
  '321:0.17,0.76,0.2,0.11': { src: art88 },
  '320:0.19,0.79,0.18,0.12': { src: art89 },
  '321:0.2,0.5,0.15,0.08': { src: art90 },
  '324:0.645,0.49,0.2,0.125': { src: art91 },
  '321:0.19,0.64,0.18,0.08': { src: art92 },
  '320:0.19,0.535,0.18,0.14': { src: art93 },
  '324:0.256,0.486,0.095,0.103': { src: art94 },
  '324:0.444,0.503,0.165,0.103': { src: art95 },
  '348:0.185,0.363,0.285,0.097': { src: art96, alt: "A younger sister happily drawing beside her younger brother, who looks bored." },
  '348:0.175,0.535,0.26,0.123': { src: art97 },
  '348:0.146,0.727,0.35,0.132': { src: art98 },
  '354:0.136,0.316,0.238,0.146': { src: art99 },
  '354:0.38,0.316,0.253,0.166': { src: art100 },
  '354:0.632,0.316,0.256,0.168': { src: art101 },
};
