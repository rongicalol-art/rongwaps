import { useAppStore } from '../store/useAppStore';
import { chineseLang } from '../utils/characters/chineseLang';

/** `lang` for Chinese text shown in the learner's script. */
export const useChineseLang = () => useAppStore((state) => chineseLang(state.characterPreference));
