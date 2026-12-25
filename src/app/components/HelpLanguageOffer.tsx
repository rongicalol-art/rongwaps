import { useState } from 'react';
import { TopToast } from '../../lib/widgets';
import { chooseHelpLanguage, offeredLanguage } from '../../services/helpLanguage';
import { useAppStore } from '../../store/useAppStore';

/** Asked in the language itself: whoever needs it can read it. */
const OFFERS = {
  id: { title: 'Baca artinya dalam bahasa Indonesia?', message: 'Arti kata, kalimat, dan penjelasan di Buku 2. Bisa diubah di Settings.', yes: 'Indonesia' },
  vi: { title: 'Xem nghĩa bằng tiếng Việt?', message: 'Nghĩa của từ, câu và phần giải thích trong Quyển 2. Có thể đổi trong Settings.', yes: 'Tiếng Việt' },
};

/**
 * Once, when a device set to Indonesian or Vietnamese opens a Book 2 lesson: its meanings can be in that language.
 * Either answer is kept; Settings changes it later. `isBusy`: something else is open over the lesson.
 */
export function HelpLanguageOffer({ isBusy }: { isBusy: boolean }) {
  const isBook2Lesson = useAppStore((state) => state.isLessonWindowOpen && state.activeBookId === 2);
  const [answered, setAnswered] = useState(false);
  if (!offeredLanguage) return null;
  const { title, message, yes } = OFFERS[offeredLanguage];
  return (
    <TopToast
      open={isBook2Lesson && !isBusy && !answered}
      icon="dictionary"
      title={title}
      message={message}
      dismissLabel="English"
      onDismiss={() => { chooseHelpLanguage('en'); setAnswered(true); }}
      actionLabel={yes}
      onAction={() => chooseHelpLanguage(offeredLanguage!)}
    />
  );
}
