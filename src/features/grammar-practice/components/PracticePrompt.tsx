import { useChineseLang } from '../../../hooks/useChineseLang';

interface PracticePromptProps {
  sub?: string;
}

/** The context line under the item's title (its `prompt`), when the picture alone doesn't set the scene. */
export function PracticePrompt({ sub }: PracticePromptProps) {
  const zh = useChineseLang();
  if (!sub) return null;
  const chinese = /[\u3400-\u9fff]/.test(sub);
  return <p lang={chinese ? zh : undefined} className={chinese
    ? `whitespace-pre-line font-chinese text-xl font-semibold leading-relaxed text-ui-ink-strong sm:text-2xl ${sub.length > 80 ? 'text-left' : 'text-center'}`
    : 'text-sm font-extrabold text-ui-muted-strong sm:text-base'}>{sub}</p>;
}
