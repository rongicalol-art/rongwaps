import assert from 'node:assert/strict';
import test from 'node:test';
import { forgetSurveyRecords, readSurveyRecord, writeSurveyRecord } from '../../src/utils/survey/surveyRecord';

const store = new Map<string, string>();
const storage: Storage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
  clear: () => { store.clear(); },
  key: (index) => Array.from(store.keys())[index] ?? null,
  get length() { return store.size; },
};

test('deleting an account takes its survey drafts off the device, and nobody else’s', () => {
  const previous = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { localStorage: storage };
  try {
    writeSurveyRecord('first', 'gone', { later: 1 });
    writeSurveyRecord('second', 'gone', { done: true });
    writeSurveyRecord('first', 'stays', { later: 2 });
    store.set('rongwaps:help-language', 'id');

    forgetSurveyRecords('gone');

    assert.equal(store.has('survey:first:gone'), false);
    assert.equal(store.has('survey:second:gone'), false);
    assert.equal(readSurveyRecord('second', 'gone').done, undefined);
    assert.equal(readSurveyRecord('first', 'stays').later, 2);
    assert.equal(store.get('rongwaps:help-language'), 'id');
    assert.equal(store.size, 2);
  } finally {
    (globalThis as { window?: unknown }).window = previous;
  }
});
