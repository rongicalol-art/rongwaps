import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The repo is public: a run's summary, log and artifacts can be read by anyone. The learner
// report may leave the runner only encrypted, and never when the key is missing.

const workflow = readFileSync('.github/workflows/learner-report.yml', 'utf8');

test('the learner report is never written to the run summary', () => {
  assert.doesNotMatch(workflow, /GITHUB_STEP_SUMMARY|GITHUB_OUTPUT/);
});

test('only the encrypted file is uploaded', () => {
  assert.equal(workflow.match(/upload-artifact/g)?.length, 1);
  const paths = [...workflow.matchAll(/^\s+path:\s*(.+)$/gm)].map((match) => match[1]);
  assert.deepEqual(paths, ['${{ runner.temp }}/sealed/learner-report.tar.age']);
  // Nothing readable is written to the uploaded folder.
  assert.deepEqual([...workflow.matchAll(/\/sealed\/(\S+?)["\s]/g)].map((match) => match[1]),
    ['learner-report.tar.age', 'learner-report.tar.age']);
});

test('a missing key stops the run before the database is read', () => {
  const check = workflow.indexOf('^age1[0-9a-z]{58}$');
  assert.ok(check > 0 && check < workflow.indexOf('PRODUCTION_DATABASE_URL'));
  assert.match(workflow, /set -euo pipefail/);
  assert.doesNotMatch(workflow, /continue-on-error|always\(\)|failure\(\)/);
});

test('database and Node errors cannot print data into the public log', () => {
  assert.match(workflow, /q\(\) \{ psql .*-v VERBOSITY=sqlstate/);
  assert.equal(workflow.match(/psql "\$DATABASE_URL"/g)?.length, 1, 'every query goes through q()');
  assert.match(workflow, /learnerReport\.mjs .*2> \/dev\/null/);
});
