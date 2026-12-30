import { useChineseLang } from '../../../hooks/useChineseLang';

const HAN_RUN = /([\p{Script=Han}][\p{Script=Han}…，、]*)/u;

/** English with Chinese words in it: the Chinese stands in the learner's character font, and a word never breaks across lines. */
export function NoteText({ children }: { children: string }) {
  const zh = useChineseLang();
  return children.split(HAN_RUN).map((part, index) => (index % 2 ? <span key={index} lang={zh} className="whitespace-nowrap font-chinese">{part}</span> : part));
}
