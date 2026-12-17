import type HanziWriterType from 'hanzi-writer';

type HanziWriterModule = typeof HanziWriterType;
export type StrokeWriter = ReturnType<HanziWriterModule['create']>;
type CreateArgs = Parameters<HanziWriterModule['create']>;

export interface StrokeWriterHandle {
  writer: StrokeWriter;
  /** Stops the writer's animation and removes what it left on `document`. Safe to call twice. */
  release: () => void;
}

/**
 * Creates a hanzi-writer and returns the way to let go of it.
 *
 * hanzi-writer has no destroy. Every writer adds `mouseup` and `touchend` listeners to `document`
 * and never removes them, and a looping animation keeps its frame timer. Without this, a closed
 * sheet keeps animating and stays in memory with its drawing, once per open.
 *
 * The library adds its listeners while `create` runs, so they are noted there and removed in `release`.
 */
export function createStrokeWriter(
  HanziWriter: HanziWriterModule,
  element: CreateArgs[0],
  character: CreateArgs[1],
  options?: CreateArgs[2],
): StrokeWriterHandle {
  const added: Array<[string, EventListenerOrEventListenerObject]> = [];
  const holder = document as { addEventListener?: Document['addEventListener'] };
  const hadOwn = Object.prototype.hasOwnProperty.call(document, 'addEventListener');
  const original = document.addEventListener;

  holder.addEventListener = function noteListener(
    this: Document,
    type: string,
    listener: EventListenerOrEventListenerObject,
    listenerOptions?: boolean | AddEventListenerOptions,
  ) {
    if (listener) added.push([type, listener]);
    original.call(document, type, listener, listenerOptions);
  } as Document['addEventListener'];

  const forget = () => {
    for (const [type, listener] of added) document.removeEventListener(type, listener);
  };

  let writer: StrokeWriter;
  try {
    writer = HanziWriter.create(element, character, options);
  } catch (error) {
    // No handle goes back to the caller, so nobody could release these later.
    forget();
    throw error;
  } finally {
    if (hadOwn) holder.addEventListener = original;
    else delete holder.addEventListener;
  }

  let released = false;
  return {
    writer,
    release: () => {
      if (released) return;
      released = true;
      writer.cancelQuiz();
      try {
        // Stops the frame timer of a running or looping animation. It throws when the stroke data failed to load.
        void writer.pauseAnimation()?.catch(() => undefined);
      } catch {
        // Nothing was animating.
      }
      forget();
    },
  };
}
