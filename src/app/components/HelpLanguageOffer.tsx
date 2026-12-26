import { TopToast } from '../../lib/widgets';
import { chooseHelpLanguage, offeredLanguage } from '../../services/helpLanguage';

/** Asked in the language itself: whoever needs it can read it. */
const OFFERS = {
  id: { title: 'Pakai aplikasi ini dalam bahasa Indonesia?', message: 'Menu, kamus, arti kata, dan penjelasan di Buku 1 dan 2. Bisa diubah di Pengaturan.', yes: 'Indonesia' },
  vi: { title: 'Dùng ứng dụng bằng tiếng Việt?', message: 'Menu, từ điển, nghĩa của từ và phần giải thích trong Quyển 1 và 2. Có thể đổi trong Cài đặt.', yes: 'Tiếng Việt' },
};

/**
 * On the landing page, once, on a device set to Indonesian or Vietnamese: the app can be in that language. Either answer is kept; Settings
 * changes it later. `isBusy`: the learner is studying or has something else open.
 */
export function HelpLanguageOffer({ isBusy, onAnswered }: { isBusy: boolean; onAnswered: () => void }) {
  if (!offeredLanguage) return null;
  const { title, message, yes } = OFFERS[offeredLanguage];
  return (
    <TopToast
      open={!isBusy}
      icon="dictionary"
      title={title}
      message={message}
      dismissLabel="English"
      onDismiss={() => { chooseHelpLanguage('en'); onAnswered(); }}
      actionLabel={yes}
      onAction={() => chooseHelpLanguage(offeredLanguage!)}
    />
  );
}
