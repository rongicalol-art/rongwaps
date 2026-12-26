import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ActionButton, Dialog, ZhuyinColumn } from '../../lib/widgets';
import { TONE_TEXT_CLASS } from '../../features/flashcards';
import { ChoiceTiles } from '../../features/practice';
import { chooseHelpLanguage, helpLanguage, offeredLanguage } from '../../services/helpLanguage';
import { flushPendingPersist, useAppStore } from '../../store/useAppStore';
import { cn } from '../../utils/cn';
import type { HelpLanguage } from '../../utils/helpText';
import type { ReadingStyle } from '../../utils/pinyin/zhuyin';

/** In the language that is picked, so whoever needs it can read it before the app starts again in it. */
const WORDS: Record<HelpLanguage, { title: string; line: string; meaning: string; zhuyin: string; language: string; reading: string; done: string; close: string }> = {
  en: {
    title: 'Study in your language', line: 'The app now speaks Indonesian and Vietnamese, and can show zhuyin instead of pinyin. Change it any time in Settings.',
    meaning: 'friend', zhuyin: 'Zhuyin 注音', language: 'App language', reading: 'Pronunciation', done: 'Start studying', close: 'Close',
  },
  id: {
    title: 'Belajar dalam bahasamu', line: 'Menu, kamus, arti kata, dan penjelasan di Buku 1 dan 2 kini berbahasa Indonesia. Bisa diubah kapan saja di Pengaturan.',
    meaning: 'teman', zhuyin: 'Zhuyin 注音', language: 'Bahasa aplikasi', reading: 'Pelafalan', done: 'Mulai belajar', close: 'Tutup',
  },
  vi: {
    title: 'Học bằng tiếng Việt', line: 'Menu, từ điển, nghĩa của từ và phần giải thích trong Quyển 1 và 2 nay đã có tiếng Việt. Có thể đổi bất cứ lúc nào trong Cài đặt.',
    meaning: 'bạn bè', zhuyin: 'Chú âm 注音', language: 'Ngôn ngữ ứng dụng', reading: 'Phát âm', done: 'Bắt đầu học', close: 'Đóng',
  },
};
const LANGUAGES = [{ value: 'en', label: 'English' }, { value: 'id', label: 'Indonesia' }, { value: 'vi', label: 'Tiếng Việt' }] as const;

/** 朋友 with the picked reading, its meaning in the picked language: each tap below changes it here. */
function SampleWord({ reading, meaning }: { reading: ReadingStyle; meaning: string }) {
  const reduceMotion = useReducedMotion();
  const toneColors = useAppStore((state) => state.toneColors);
  const appear = (from: { x?: number; y?: number }, delay = 0) => ({
    initial: reduceMotion ? false : { opacity: 0, ...from },
    animate: { opacity: 1, x: 0, y: 0 },
    transition: { duration: 0.32, delay, ease: [0.16, 1, 0.3, 1] as const },
  });
  return (
    <div className="flex h-44 shrink-0 flex-col items-center justify-center bg-brand-primary-soft [@media(max-height:620px)]:h-36">
      <div lang="zh-Hant" className="flex h-24 items-end font-chinese text-[60px] font-bold leading-none">
        {([['朋', 'péng', 2], ['友', 'yǒu', 3]] as const).map(([char, syllable, tone], index) => {
          const ink = toneColors ? TONE_TEXT_CLASS[tone] : 'text-ui-ink-strong';
          return reading === 'zhuyin' ? (
            <motion.span key={char} layout={!reduceMotion} className={cn('relative flex', ink)}>
              {char}
              <motion.span key="zhuyin" {...appear({ x: -10 }, index * 0.06)} className="zy zy-word self-stretch"><ZhuyinColumn syllable={syllable} /></motion.span>
            </motion.span>
          ) : (
            <motion.span key={char} layout={!reduceMotion} className={cn('flex flex-col items-center gap-1.5 px-1', ink)}>
              <motion.span key="pinyin" {...appear({ y: 10 }, index * 0.06)} className="font-sans text-lg font-extrabold leading-none tracking-wide">{syllable}</motion.span>
              {char}
            </motion.span>
          );
        })}
      </div>
      <motion.span key={meaning} {...appear({ y: 8 })} className="mt-3 text-2xl font-extrabold leading-none text-ui-ink-strong">{meaning}</motion.span>
    </div>
  );
}

/**
 * Tells every learner, once, that the app can be in their language and show zhuyin, and lets them choose both right
 * here. Closing it keeps everything as it was.
 */
export function StudyYourWay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const reduceMotion = useReducedMotion();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [language, setLanguage] = useState<HelpLanguage>(offeredLanguage ?? helpLanguage);
  const [reading, setReading] = useState<ReadingStyle>(() => useAppStore.getState().readingStyle);
  const words = WORDS[language];

  const keep = () => {
    // The device's language has been asked about, so it isn't asked again.
    chooseHelpLanguage(helpLanguage);
    onClose();
  };
  const finish = () => {
    if (reading !== useAppStore.getState().readingStyle) useAppStore.getState().updatePreferences({ readingStyle: reading });
    onClose();
    // Another language starts the app again: the reading is saved first.
    void flushPendingPersist().finally(() => chooseHelpLanguage(language));
  };

  return (
    <Dialog.Root open={open} onClose={keep}>
      {/* Shown once, moments after the app opens: a tap meant for the screen under it must not close it unread. */}
      <Dialog.Backdrop closeOnClick={false} className="cursor-default" />
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 36, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="relative flex w-full max-w-md"
      >
        <Dialog.Content initialFocusRef={bodyRef} className="overflow-hidden p-0 sm:p-0">
          <div ref={bodyRef} tabIndex={-1} translate="no" lang={language} className="flex min-h-0 flex-1 flex-col overflow-y-auto outline-none">
            <SampleWord reading={reading} meaning={words.meaning} />
            <div className="flex flex-col gap-3 px-5 pb-5 pt-5 sm:px-6 sm:pb-6">
              <Dialog.Title className="whitespace-normal text-center text-2xl leading-tight">{words.title}</Dialog.Title>
              <Dialog.Description className="mb-1 min-h-16 text-balance text-center text-[15px] leading-snug">{words.line}</Dialog.Description>
              <ChoiceTiles label={words.language} value={language} options={LANGUAGES} onChange={setLanguage} />
              <ChoiceTiles
                label={words.reading}
                value={reading}
                options={[{ value: 'pinyin', label: 'Pinyin' }, { value: 'zhuyin', label: words.zhuyin }]}
                onChange={setReading}
              />
              <div className="pt-2"><ActionButton size="lg" fullWidth onClick={finish}>{words.done}</ActionButton></div>
            </div>
          </div>
          <Dialog.Close label={words.close} className="absolute right-2 top-2" />
        </Dialog.Content>
      </motion.div>
    </Dialog.Root>
  );
}
