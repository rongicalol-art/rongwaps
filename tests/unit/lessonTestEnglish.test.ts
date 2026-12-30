import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

/**
 * A lesson test's English lines stay English for every learner (behind the test's "English" switch). The interface
 * translator would otherwise run its sentence patterns over them: "From nine in the morning to three…" came out as
 * "Dari nine in the morning ke three…". `translate="no"` keeps them as written, `lang="en"` gives them an English voice.
 */
test('the English lines of a lesson test are never put through the interface translator', () => {
  for (const file of ['BookletItem.tsx', 'ScriptSheet.tsx']) {
    const source = readFileSync(`src/screens/lesson-test/components/${file}`, 'utf8');
    const shown = source.split('\n').filter((line) => /\{(?:[\w.?]*\.english|value|paragraph)\}<\/(?:span|p)>/.test(line));
    assert.ok(shown.length > 0, `${file}: no English lines found; update this test`);
    for (const line of shown) assert.match(line, /translate="no"/, `${file}: ${line.trim()}`);
  }
});
