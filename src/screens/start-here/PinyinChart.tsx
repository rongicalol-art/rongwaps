import { useEffect, useMemo, useState } from 'react';
import { SegmentedControl } from '../../lib/widgets';
import { getPronunciationAudioIndex } from '../../services/pronunciationAudio';
import { cn } from '../../utils/cn';
import type { Tone } from './data/types';
import { TuneIcon } from './stage/TuneLines';
import { useClips, WRONG_RECORDINGS } from './useClips';

const INITIALS = ['', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'z', 'c', 's', 'zh', 'ch', 'sh', 'r', 'j', 'q', 'x'];
const FINALS = ['a', 'o', 'e', 'i', 'u', 'ü', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'ong', 'er', 'ia', 'ie', 'iao', 'iu', 'ian', 'in', 'iang', 'ing', 'iong', 'ua', 'uo', 'uai', 'ui', 'uan', 'un', 'uang', 'ueng', 'üe', 'üan', 'ün'];
/** Without an initial a final starting with i, u or ü is written with y or w. */
const ALONE: Record<string, string> = {
  i: 'yi', u: 'wu', ü: 'yu', ia: 'ya', ie: 'ye', iao: 'yao', iu: 'you', ian: 'yan', in: 'yin', iang: 'yang', ing: 'ying', iong: 'yong',
  ua: 'wa', uo: 'wo', uai: 'wai', ui: 'wei', uan: 'wan', un: 'wen', uang: 'wang', ueng: 'weng', üe: 'yue', üan: 'yuan', ün: 'yun',
};
const TONES: Tone[] = [1, 2, 3, 4];

/** After j, q and x the dots of ü are left off; everywhere else a syllable is written as its pieces. */
function spelled(initial: string, final: string): string {
  if (!initial) return ALONE[final] ?? final;
  if (final.startsWith('ü')) return 'jqx'.includes(initial) ? initial + final.replace('ü', 'u') : initial + final;
  return 'jqx'.includes(initial) && final.startsWith('u') ? '' : initial + final;
}

/** Every syllable there is. A box that stays empty is a sound Chinese does not have. */
export function PinyinChart() {
  const clips = useClips();
  const [tone, setTone] = useState<Tone>(1);
  const [on, setOn] = useState('');
  const [recorded, setRecorded] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let isCurrent = true;
    void getPronunciationAudioIndex().then((index) => { if (isCurrent) setRecorded(new Set(index.keys())); }).catch(() => {});
    return () => { isCurrent = false; };
  }, []);
  const rows = useMemo(() => INITIALS.map((initial) => ({
    initial,
    cells: FINALS.map((final) => {
      const syllable = spelled(initial, final);
      return TONES.some((each) => recorded.has(syllable + each)) ? syllable : '';
    }),
  })), [recorded]);
  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex shrink-0 justify-center border-b-2 border-ui-divider p-3">
        <SegmentedControl ariaLabel="Tone" value={String(tone)} onChange={(value) => setTone(Number(value) as Tone)}
          options={TONES.map((each) => ({ value: String(each), label: <TuneIcon tunes={[each]} className="h-5 text-current" />, buttonProps: { 'aria-label': `Tone ${each}` } }))} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
        <table className="border-separate border-spacing-0 text-center text-lg font-bold">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-20 h-11 min-w-12 border-b-2 border-r-2 border-ui-divider bg-ui-surface" />
              {FINALS.map((final) => <th key={final} scope="col" translate="no" className="sh-fin sticky top-0 z-10 h-11 min-w-16 border-b-2 border-ui-divider bg-ui-surface px-2 font-extrabold">{final}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ initial, cells }) => (
              <tr key={initial}>
                <th scope="row" translate="no" className="sh-ini sticky left-0 z-10 h-12 min-w-12 border-r-2 border-ui-divider bg-ui-surface font-extrabold">{initial}</th>
                {cells.map((syllable, at) => {
                  const key = syllable + tone;
                  const hasSound = recorded.has(key) && !WRONG_RECORDINGS.has(key);
                  return (
                    <td key={FINALS[at]} className="h-12 border-b border-ui-divider p-0.5">
                      {syllable && (
                        <button type="button" translate="no" disabled={!hasSound} onClick={() => { setOn(key); clips.play([key]); }}
                          className={cn('h-11 w-full rounded-sm px-1.5 focus-ring-inline', !hasSound ? 'text-ui-muted opacity-50' : on === key ? 'bg-brand-primary-soft text-brand-primary-deep' : 'text-ui-ink-strong hover:bg-ui-hover')}>
                          {syllable}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
