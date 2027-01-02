import { SURVEY_QUESTIONS } from '../../../shared/learnerSurvey';
import { preloadLottie } from '../../lib/widgets';
import { preloadImages } from '../../utils/browser/preloadAssets';

const OWN = import.meta.glob<string>('../../assets/icons/survey/*.svg', { eager: true, query: '?url&no-inline', import: 'default' });
const FLAT = import.meta.glob<string>([
  '../../assets/icons/flat/{book-bookmark,book-gold,bubbles-alt,device-mobile-phone,device-tablet,dictionary,flame,headphone,layers,microphone}.svg',
  '../../assets/icons/flat/{notepad,pencil,profile-characters,puzzle,search,sign-down,sign-question,sign-right,sign-up}.svg',
], { eager: true, query: '?url&no-inline', import: 'default' });

export const surveyIcon = (name: string): string | undefined =>
  OWN[`../../assets/icons/survey/${name}.svg`] ?? FLAT[`../../assets/icons/flat/${name}.svg`];

type Layer = { nm?: string };

/** The app's bird without the drop shadow drawn for its celebration: here it sits on a cloud. */
export const loadSurveyBird = () => import('../../assets/animations/deck-complete-bird.json').then(({ default: bird }) => ({
  ...bird,
  assets: bird.assets.map((asset) => ('layers' in asset && asset.layers
    ? { ...asset, layers: (asset.layers as Layer[]).filter((layer) => layer.nm !== 'Shadow') } : asset)),
}));

export function preloadSurvey(): Promise<unknown> {
  const icons = ['notepad', ...SURVEY_QUESTIONS.flatMap((question) => question.options.map((option) => option.icon))];
  return Promise.all([preloadLottie(), loadSurveyBird(), preloadImages(icons.map(surveyIcon))]);
}
