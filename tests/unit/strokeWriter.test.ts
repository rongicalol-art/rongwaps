import assert from 'node:assert/strict';
import test from 'node:test';
import type HanziWriterType from 'hanzi-writer';
import { createStrokeWriter } from '../../src/utils/browser/strokeWriter';

/** A stand-in for `document` that counts its listeners, so the test sees what a writer leaves behind. */
class FakeDocument extends EventTarget {
  listeners = new Set<EventListenerOrEventListenerObject>();
  override addEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    if (listener) this.listeners.add(listener);
    super.addEventListener(type, listener);
  }
  override removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    if (listener) this.listeners.delete(listener);
    super.removeEventListener(type, listener);
  }
}

/** Behaves like hanzi-writer where it matters here: `create` adds two document listeners and never removes them. */
function fakeHanziWriter(log: string[], options: { failOnPause?: boolean } = {}) {
  return {
    create: () => {
      document.addEventListener('mouseup', () => undefined);
      document.addEventListener('touchend', () => undefined);
      return {
        cancelQuiz: () => { log.push('cancelQuiz'); },
        pauseAnimation: () => {
          if (options.failOnPause) throw new Error('Failed to load character data.');
          log.push('pauseAnimation');
          return Promise.resolve();
        },
      };
    },
  } as unknown as typeof HanziWriterType;
}

function withFakeDocument(run: (fake: FakeDocument) => void) {
  const scope = globalThis as unknown as { document?: unknown };
  const before = scope.document;
  const fake = new FakeDocument();
  scope.document = fake;
  try {
    run(fake);
  } finally {
    scope.document = before;
  }
}

test('stroke writer: release stops the animation and removes the listeners the writer added', () => {
  withFakeDocument((fake) => {
    const log: string[] = [];
    const handle = createStrokeWriter(fakeHanziWriter(log), {} as HTMLElement, '說');
    assert.equal(fake.listeners.size, 2);

    handle.release();
    assert.equal(fake.listeners.size, 0);
    assert.deepEqual(log, ['cancelQuiz', 'pauseAnimation']);

    handle.release();
    assert.deepEqual(log, ['cancelQuiz', 'pauseAnimation'], 'a second release does nothing');
  });
});

test('stroke writer: opening and closing many times leaves nothing behind', () => {
  withFakeDocument((fake) => {
    for (let i = 0; i < 20; i += 1) {
      createStrokeWriter(fakeHanziWriter([]), {} as HTMLElement, '說').release();
    }
    assert.equal(fake.listeners.size, 0);
  });
});

test('stroke writer: listeners added by other code are left alone', () => {
  withFakeDocument((fake) => {
    const other = () => undefined;
    document.addEventListener('mouseup', other);
    const handle = createStrokeWriter(fakeHanziWriter([]), {} as HTMLElement, '說');
    document.addEventListener('touchend', other);

    handle.release();
    assert.deepEqual([...fake.listeners], [other]);
    assert.equal(Object.prototype.hasOwnProperty.call(fake, 'addEventListener'), false, 'document keeps its own addEventListener');
  });
});

test('stroke writer: release still removes the listeners when the stroke data never loaded', () => {
  withFakeDocument((fake) => {
    const handle = createStrokeWriter(fakeHanziWriter([], { failOnPause: true }), {} as HTMLElement, '說');
    assert.doesNotThrow(() => handle.release());
    assert.equal(fake.listeners.size, 0);
  });
});

test('stroke writer: a writer that fails while it is created leaves no listeners behind', () => {
  withFakeDocument((fake) => {
    const failing = {
      create: () => {
        document.addEventListener('mouseup', () => undefined);
        throw new Error('The target element is gone.');
      },
    } as unknown as typeof HanziWriterType;

    assert.throws(() => createStrokeWriter(failing, {} as HTMLElement, '說'), /target element/);
    assert.equal(fake.listeners.size, 0);
    assert.equal(Object.prototype.hasOwnProperty.call(fake, 'addEventListener'), false, 'document keeps its own addEventListener');
  });
});
