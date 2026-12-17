import assert from 'node:assert/strict';
import test from 'node:test';
import { turnOnProblem } from '../../src/app/components/StudyReminderSettings';
import { turnOnReminders } from '../../src/services/reminderService';

const draft = async () => ({ plan: [], hour: 20, writtenAt: 0 });

function permissionAnswer(t: test.TestContext, answer: NotificationPermission) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Notification');
  Object.defineProperty(globalThis, 'Notification', { configurable: true, value: { permission: 'default', requestPermission: async () => answer } });
  t.after(() => { if (original) Object.defineProperty(globalThis, 'Notification', original); else Reflect.deleteProperty(globalThis, 'Notification'); });
}

test('closing the permission question leaves reminders off without blaming the connection', async (t) => {
  permissionAnswer(t, 'default');
  const outcome = await turnOnReminders(draft);
  assert.equal(outcome, 'dismissed');
  assert.equal(turnOnProblem(outcome as 'dismissed'), 'Reminders stay off. Turn them on any time.');
});

test('a blocked question and a real failure keep their own lines', async (t) => {
  permissionAnswer(t, 'denied');
  assert.equal(await turnOnReminders(draft), 'blocked');
  assert.match(turnOnProblem('blocked'), /blocked/);
  // Granted, but this browser can't subscribe (no service worker here): a real failure.
  permissionAnswer(t, 'granted');
  assert.equal(await turnOnReminders(draft), 'failed');
  assert.match(turnOnProblem('failed'), /Check your connection/);
});
