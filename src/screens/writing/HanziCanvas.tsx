import React, { useRef, useEffect, useCallback, useState } from 'react';
import type HanziWriterType from 'hanzi-writer';
import type { StrokeData } from 'hanzi-writer';
import { DESIGN_TOKENS } from '../../data/designTokens';
import { loadHanziCharacterData } from '../../services/contentAssetService';
import { ActionButton } from '../../lib/widgets';
import { useChineseLang } from '../../hooks/useChineseLang';
import { debugLogger } from '../../utils/debug/debugLogger';
import { resolveDesignTokenColor } from '../../utils/browser/resolveDesignTokenColor';

type HanziWriterModule = typeof HanziWriterType;
type HanziWriterInstance = ReturnType<HanziWriterModule['create']>;

/** One stroke the learner drew: whether the canvas rejected it, and how many strokes the character has. */
export interface WritingStroke { mistake: boolean; strokeCount: number }

const QUIZ_OPTIONS = { showHintAfterMisses: 1, leniency: 1.5 } as const;

export function HanziCanvas({ 
  char, 
  status, 
  onComplete,
  size = 280,
  showOutline = true,
  animateSignal = 0,
  onAnimationStart,
  onAnimationEnd,
  onStroke,
  accentHex = DESIGN_TOKENS.color.brand.primary,
}: { 
  char: string; 
  status: 'idle' | 'quizzing' | 'completed'; 
  onComplete: () => void;
  onStroke?: (stroke: WritingStroke) => void;
  size?: number;
  showOutline?: boolean;
  animateSignal?: number;
  onAnimationStart?: () => void;
  onAnimationEnd?: () => void;
  accentHex?: string;
  accentEdge?: string;
  bgAccent?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [writer, setWriter] = useState<HanziWriterInstance | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const chineseLang = useChineseLang();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const isAnimatingRef = useRef(false);
  /** The "show stroke order" tap this canvas already played: a new character's canvas waits for a new tap. */
  const playedAnimateSignalRef = useRef(animateSignal);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onStrokeRef = useRef(onStroke);
  onStrokeRef.current = onStroke;
  const onAnimationStartRef = useRef(onAnimationStart);
  onAnimationStartRef.current = onAnimationStart;
  const onAnimationEndRef = useRef(onAnimationEnd);
  onAnimationEndRef.current = onAnimationEnd;
  const showOutlineRef = useRef(showOutline);
  showOutlineRef.current = showOutline;
  const statusRef = useRef(status);
  statusRef.current = status;

  /** Every quiz start (first load, status change, after the stroke-order animation) grades strokes the same way. */
  const startQuiz = useCallback((target: HanziWriterInstance) => {
    const report = (stroke: StrokeData, mistake: boolean) => onStrokeRef.current?.({
      mistake, strokeCount: stroke.strokeNum + stroke.strokesRemaining + (mistake ? 0 : 1),
    });
    target.hideCharacter();
    target.quiz({
      ...QUIZ_OPTIONS,
      onMistake: (stroke) => report(stroke, true),
      onCorrectStroke: (stroke) => report(stroke, false),
      onComplete: () => onCompleteRef.current(),
    });
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    let canceled = false;
    setLoadFailed(false);
    const resolvedStrokeColor = resolveDesignTokenColor(accentHex, '#0284C7');
    const resolvedDangerColor = resolveDesignTokenColor(DESIGN_TOKENS.color.feedback.danger, '#FF4B4B');
    const resolvedOutlineColor = resolveDesignTokenColor(DESIGN_TOKENS.color.border, '#C3C8CC');

    let currentWriter: HanziWriterInstance | null = null;

    // Load hanzi-writer on first use so it is code-split out of the main bundle.
    Promise.all([import('hanzi-writer'), loadHanziCharacterData(char)]).then(([{ default: HanziWriter }, strokes]) => {
      if (canceled || !containerRef.current) return;
      containerRef.current.innerHTML = '';
      const writerInstance = HanziWriter.create(containerRef.current, char, {
        renderer: 'svg',
        width: size,
        height: size,
        padding: size * 0.08,
        showCharacter: false,
        showHintAfterMisses: 1,
        highlightOnComplete: false,
        showOutline: true,
        strokeColor: resolvedStrokeColor,
        highlightColor: resolvedDangerColor,
        outlineColor: resolvedOutlineColor,
        drawingWidth: Math.max(10, size * 0.08),
        strokeAnimationSpeed: 1.8,
        delayBetweenStrokes: 180,
        strokeFadeDuration: 250,
        leniency: 1.5,
        charDataLoader: () => strokes,
      });

      currentWriter = writerInstance;

      // Immediately initialize outline state
      if (showOutlineRef.current) {
        writerInstance.showOutline();
      } else {
        writerInstance.hideOutline();
      }

      // Immediately initialize quiz mode if status is quizzing
      if (statusRef.current === 'quizzing') {
        startQuiz(writerInstance);
      } else if (statusRef.current === 'completed') {
        writerInstance.showCharacter();
      }

      setWriter(writerInstance);
    }).catch((error) => {
      debugLogger.error('App', `Writing strokes unavailable for ${char}`, error);
      if (!canceled) setLoadFailed(true);
    });

    return () => {
      canceled = true;
      setWriter(null);
      if (currentWriter) {
        currentWriter.cancelQuiz();
      }
    };
  }, [accentHex, char, size, loadAttempt, startQuiz]);

  useEffect(() => {
    if (!writer) return;
    if (showOutline) {
      writer.showOutline();
    } else {
      writer.hideOutline();
    }
  }, [writer, showOutline]);

  useEffect(() => {
    if (!writer) return;
    if (isAnimatingRef.current) return;
    
    if (status === 'quizzing') {
      startQuiz(writer);
    } else if (status === 'completed') {
      writer.cancelQuiz();
      writer.showCharacter();
    } else {
      // idle
      writer.cancelQuiz();
      writer.hideCharacter();
    }
  }, [writer, status, startQuiz]);

  // Handle on-demand stroke order animation
  useEffect(() => {
    if (!writer || !animateSignal || animateSignal === playedAnimateSignalRef.current) return;
    playedAnimateSignalRef.current = animateSignal;

    let canceled = false;
    isAnimatingRef.current = true;
    onAnimationStartRef.current?.();

    writer.cancelQuiz();
    writer.showOutline();

    let finished = false;
    const finishAnimation = () => {
      if (finished) return;
      finished = true;
      isAnimatingRef.current = false;
      onAnimationEndRef.current?.();

      if (!canceled && statusRef.current === 'quizzing') {
        if (!showOutlineRef.current) {
          writer.hideOutline();
        } else {
          writer.showOutline();
        }
        startQuiz(writer);
      }
    };

    const animPromise = writer.animateCharacter({
      onComplete: finishAnimation,
    });

    animPromise?.catch?.(() => {
      finishAnimation();
    });

    return () => {
      canceled = true;
      isAnimatingRef.current = false;
      onAnimationEndRef.current?.();
      if (writer) {
        writer.cancelQuiz();
      }
    };
  }, [writer, animateSignal, startQuiz]);

  return (
    <div
      data-canvas-container="true"
      className="relative mx-auto select-none pointer-events-auto"
      style={{ width: size, height: size }}
      onClick={(e) => e.stopPropagation()}
    >
      <div 
        className="absolute inset-0 overflow-hidden rounded-feature bg-ui-surface border-0 border-b-[length:var(--depth-lg)] border-b-ui-border shadow-ambient-sm"
      >
        {/* Background Grid Lines (Tiánzìgé format) */}
        {!loadFailed && (
          <div className="absolute inset-x-0 inset-y-0 pointer-events-none flex items-center justify-center opacity-30">
            <div className="w-full h-[2px] border-t-2 border-dashed border-ui-muted" />
            <div className="absolute h-full w-[2px] border-l-2 border-dashed border-ui-muted" />
          </div>
        )}
      </div>
      <div 
        ref={containerRef} 
        role="group"
        aria-label={`Draw the Chinese character ${char} using its stroke order`}
        aria-hidden={loadFailed || undefined}
        className="absolute inset-0 z-10"
        style={{ touchAction: 'none' }} // Prevents browser scroll while drawing
      />
      {/* Mounted before the message, so screen readers announce it when it arrives. */}
      <p role="status" className="sr-only">{loadFailed ? 'The strokes didn’t load' : ''}</p>
      {loadFailed && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3">
          <span lang={chineseLang} className="font-chinese leading-none text-ui-ink-strong" style={{ fontSize: size * 0.4 }}>{char}</span>
          <p aria-hidden="true" className="text-sm font-bold text-ui-muted">The strokes didn&apos;t load</p>
          <ActionButton variant="secondary" size="sm" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
            Try again
          </ActionButton>
        </div>
      )}
    </div>
  );
}

interface SingleCharProps {
  char: string;
  status: 'idle' | 'quizzing' | 'completed'; 
  onComplete: () => void;
  size?: number;
  showOutline?: boolean;
  animateSignal?: number;
  onAnimationStart?: () => void;
  onAnimationEnd?: () => void;
  onStroke?: (stroke: WritingStroke) => void;
  accentHex?: string;
}

function NonHanziCharacter({
  char,
  status,
  onComplete,
  size,
}: Pick<SingleCharProps, 'char' | 'status' | 'onComplete' | 'size'> & { size: number }) {
  useEffect(() => {
    if (status !== 'quizzing') return;
    const timer = window.setTimeout(onComplete, 300);
    return () => window.clearTimeout(timer);
  }, [onComplete, status]);

  return (
    <div
      data-canvas-container="true"
      className="relative mx-auto select-none pointer-events-auto"
      style={{ width: size, height: size }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="absolute inset-0 flex items-center justify-center rounded-feature border-0 border-b-[length:var(--depth-lg)] border-b-ui-border bg-ui-surface font-chinese text-ui-ink-strong shadow-ambient-sm"
      >
        <span style={{ fontSize: size * 0.5 }}>{char}</span>
      </div>
    </div>
  );
}

export function SingleChar({
  char,
  status,
  onComplete,
  size = 280,
  showOutline = true,
  animateSignal = 0,
  onAnimationStart,
  onAnimationEnd,
  onStroke,
  accentHex,
}: SingleCharProps) {
  const isHanzi = /[\u4e00-\u9fa5\u3400-\u4dbf\u2e80-\u2fdf]/.test(char);
  const handleComplete = useCallback(onComplete, [onComplete]);

  if (!isHanzi) {
    return (
      <NonHanziCharacter
        char={char}
        status={status}
        onComplete={handleComplete}
        size={size}
      />
    );
  }

  return (
    <HanziCanvas
      char={char}
      status={status}
      onComplete={handleComplete}
      size={size}
      showOutline={showOutline}
      animateSignal={animateSignal}
      onAnimationStart={onAnimationStart}
      onAnimationEnd={onAnimationEnd}
      onStroke={onStroke}
      accentHex={accentHex}
    />
  );
}
