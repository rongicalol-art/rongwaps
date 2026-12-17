import { debugLogger } from '../../../utils/debug/debugLogger';
import React, { useRef, useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { DESIGN_TOKENS } from '../../../data/designTokens';
import { loadHanziCharacterData } from '../../../services/contentAssetService';
import { resolveDesignTokenColor } from '../../../utils/browser/resolveDesignTokenColor';
import { createStrokeWriter, type StrokeWriterHandle } from '../../../utils/browser/strokeWriter';

interface StrokeOrderBoxProps {
  char: string;
  size?: number;
  accentHex?: string;
  className?: string;
}

export function StrokeOrderBox({ char, size = 140, accentHex = DESIGN_TOKENS.color.brand.primary, className = '' }: StrokeOrderBoxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const writerRef = useRef<StrokeWriterHandle | null>(null);
  const reduceMotion = useReducedMotion();
  const [strokeDataFailed, setStrokeDataFailed] = useState(false);

  useEffect(() => {
    setStrokeDataFailed(false);
    const container = containerRef.current;
    let canceled = false;

    const resolvedStrokeColor = resolveDesignTokenColor(accentHex, '#3A7CA5');
    const resolvedOutlineColor = resolveDesignTokenColor(DESIGN_TOKENS.color.border, '#C3C8CC');

    // Load hanzi-writer on first use so it is code-split out of the main bundle.
    import('hanzi-writer')
      .then(({ default: HanziWriter }) => {
        if (canceled || !container) return;
        container.innerHTML = '';
        const handle = createStrokeWriter(HanziWriter, container, char, {
          renderer: 'svg',
          width: size,
          height: size,
          padding: size * 0.08,
          showCharacter: true,
          showOutline: true,
          strokeColor: resolvedStrokeColor,
          outlineColor: resolvedOutlineColor,
          strokeAnimationSpeed: 2,
          delayBetweenStrokes: 100,
          delayBetweenLoops: 1500,
          charDataLoader: (requestedChar, onLoad, onError) => {
            loadHanziCharacterData(requestedChar)
              .then((data) => {
                if (!canceled) onLoad(data);
              })
              .catch((error) => {
                debugLogger.error('App', `Stroke data unavailable for ${requestedChar}`, error);
                if (!canceled) setStrokeDataFailed(true);
                onError(error);
              });
          },
        });
        writerRef.current = handle;
        if (!reduceMotion) handle.writer.loopCharacterAnimation();
      })
      .catch((error) => {
        debugLogger.error('App', 'Failed to load hanzi-writer module', error);
        if (!canceled) setStrokeDataFailed(true);
      });

    return () => {
      canceled = true;
      // The looping animation and the writer's document listeners outlive the sheet unless released.
      writerRef.current?.release();
      writerRef.current = null;
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [char, size, accentHex, reduceMotion]);

  return (
     <button
       type="button"
       aria-label={`Replay stroke order for ${char}`}
       disabled={strokeDataFailed}
       className={`relative overflow-hidden rounded-feature transition-transform active:scale-95 focus-ring disabled:cursor-default disabled:active:scale-100 ${className}`}
       style={{ width: size, height: size }}
       onClick={() => writerRef.current?.writer.loopCharacterAnimation()}
     >
        <div
          ref={containerRef}
          className={`absolute inset-0 z-10 ${strokeDataFailed ? 'invisible' : ''}`}
        />
        {strokeDataFailed && (
          <span
            aria-hidden="true"
            className="absolute inset-0 z-20 flex items-center justify-center font-chinese font-black leading-none"
            style={{ fontSize: size * 0.62, color: resolveDesignTokenColor(accentHex, '#3A7CA5') }}
          >
            {char}
          </span>
        )}
     </button>
  );
}
