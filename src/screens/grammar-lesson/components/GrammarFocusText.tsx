import { useMemo, type HTMLAttributes } from 'react';
import type { GrammarWordToken } from '../../../types/models';
import { cn } from '../../../utils/cn';
import { ContextualChineseText } from '../../../lib/widgets';
import { getGrammarSemanticRole, getSemanticRoleClasses } from '../../../utils/grammar/grammarSemanticRoles';

export interface GrammarFocusTextProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  text: string;
  terms?: string[];
  variant?: 'title' | 'body' | 'sentence';
  contextTokens?: GrammarWordToken[];
  characterPreference?: 'traditional' | 'simplified';
  onOpenWord?: (word: string) => void;
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CJK_REGEX = /[\u3400-\u9FFF\uF900-\uFAFF]/;
/** Chinese quoted in an explanation. A short quote stays on one line; a whole sentence may break. */
const QUOTED_CHINESE = /(\p{Script=Han}[\p{Script=Han}，、…]*)/u;
const SHORT_QUOTE = 10;

export function GrammarFocusText({
  text,
  terms = [],
  className,
  contextTokens,
  characterPreference,
  onOpenWord,
  ...props
}: GrammarFocusTextProps) {
  const termsKey = terms.filter(Boolean).join('\0');
  const { focusSet, parts } = useMemo(() => {
    if (!termsKey) return { focusSet: null, parts: null };
    const uniqueTerms = [...new Set(termsKey.split('\0'))].sort((a, b) => b.length - a.length);
    return {
      focusSet: new Set(uniqueTerms),
      parts: text.split(new RegExp(`(${uniqueTerms.map(escapeRegExp).join('|')})`, 'g')),
    };
  }, [text, termsKey]);

  if (onOpenWord) {
    return (
      <span className={className} {...props}>
        {text.split(QUOTED_CHINESE).map((part, index) => (index % 2 === 0 ? part : (
          <ContextualChineseText
            key={index}
            text={part}
            tokens={contextTokens}
            focusTerms={terms}
            characterPreference={characterPreference}
            onOpenWord={onOpenWord}
            className={part.length <= SHORT_QUOTE ? 'whitespace-nowrap' : undefined}
          />
        )))}
      </span>
    );
  }
  if (!focusSet || !parts) return <span className={className} {...props}>{text}</span>;

  return (
    <span className={className} {...props}>
      {parts.map((part, index) => {
        if (!focusSet.has(part)) return part;
        const role = getGrammarSemanticRole(part);
        const colorClass = getSemanticRoleClasses(role);
        return (
          <mark
            key={`${part}-${index}`}
            className={cn(
              'box-decoration-clone font-black',
              colorClass,
              CJK_REGEX.test(part) ? 'font-chinese' : 'font-sans',
            )}
          >
            {part}
          </mark>
        );
      })}
    </span>
  );
}
