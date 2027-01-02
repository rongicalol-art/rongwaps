import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveCloudMetadataPatch,
  resolveGuestFolderMigration,
  type CloudMetadataOptions,
} from '../../src/utils/sync/cloudMetadata';

const LOCAL = {
  activeBookId: 2,
  selectedLessonParts: { '2:1': [1], '3:1': [2] },
};

test('a card-delta pull with no cloud metadata leaves local state untouched', () => {
  const patch = resolveCloudMetadataPatch({}, LOCAL, { isAccountSwitch: false });

  assert.deepEqual(patch, {});
});

test('present cloud metadata patches local state on a normal pull', () => {
  const patch = resolveCloudMetadataPatch(
    {
      favorites: ['a'],
      activeBookId: 3,
      characterPreference: 'simplified',
      selectedBooks: [3],
    },
    LOCAL,
    { isAccountSwitch: false },
  );

  assert.deepEqual(patch, {
    favorites: ['a'],
    activeBookId: 3,
    selectedBooks: [3],
  });
});

test('legacy flat lesson list converts to the active book parts map', () => {
  const patch = resolveCloudMetadataPatch(
    { selectedLessons: [2, 5] },
    LOCAL,
    { isAccountSwitch: false },
  );

  assert.deepEqual(patch.selectedLessonParts, {
    '3:1': [2],
    '2:2': [1],
    '2:5': [1],
  });
});

test('the parts being studied survive a pull that brings no new choice', () => {
  const local = { activeBookId: 1, selectedLessonParts: { '1:1': [2], '1:2': [1, 2, 3] } };
  const base = { activeBookId: 1, selectedLessons: [1, 2] };
  const pull = (metadata: Record<string, unknown>, options: Partial<CloudMetadataOptions> = {}) =>
    resolveCloudMetadataPatch(metadata, local, { isAccountSwitch: false, lessonChoiceBase: base, ...options });

  // Reopening the app: the account still holds what this device last saved, or what it saved before a newer choice here.
  assert.deepEqual(pull({ activeBookId: 1, selectedLessons: [2, 1] }), {});
  assert.deepEqual(resolveCloudMetadataPatch({ activeBookId: 1, selectedLessons: [] }, local,
    { isAccountSwitch: false, lessonChoiceBase: { activeBookId: 1, selectedLessons: [] } }), {});
  // Another device chose again: its lessons come over, and a lesson studied here too keeps its parts.
  assert.deepEqual(pull({ activeBookId: 1, selectedLessons: [2, 5] }), { selectedLessonParts: { '1:2': [1, 2, 3], '1:5': [1] } });
  assert.deepEqual(pull({ activeBookId: 2, selectedLessons: [4] }),
    { activeBookId: 2, selectedLessonParts: { ...local.selectedLessonParts, '2:4': [1] } });
  // Not while a practice is open here, nor on a device from before the choice was remembered.
  assert.deepEqual(pull({ activeBookId: 2, selectedLessons: [4] }, { isPractising: true }), {});
  assert.deepEqual(pull({ activeBookId: 2, selectedLessons: [4] }, { lessonChoiceBase: 'unknown' }), {});
  // Another account always gets its own lessons, never this one's parts.
  assert.deepEqual(pull({ activeBookId: 1, selectedLessons: [2] }, { isAccountSwitch: true, isPractising: true }).selectedLessonParts, { '1:2': [1] });
});

test('device-local keys left in old profile rows are ignored', () => {
  const patch = resolveCloudMetadataPatch(
    { activeTab: 'library', sessionProgressIndex: { shared_deck_2_1: 9 } },
    LOCAL,
    { isAccountSwitch: false },
  );

  assert.deepEqual(patch, {});
});

test('account switch resets missing fields to fresh-account defaults', () => {
  const patch = resolveCloudMetadataPatch({}, LOCAL, { isAccountSwitch: true });

  assert.deepEqual(patch, {
    displayName: '', avatarColor: 'blue', coverPreset: 'clay', avatarPath: null, coverPath: null, googlePhoto: null,
    favorites: [],
    activeBookId: 1,
    characterPreference: 'traditional',
    selectedLessonParts: { '2:1': [1], '3:1': [2] },
    selectedBooks: [],
  });
});

test('guest folders migrate only on a first account switch', () => {
  const guestFolders = [{ id: 'f1' }, { id: 'f2' }];

  assert.deepEqual(
    resolveGuestFolderMigration({
      isAccountSwitch: true,
      prePullFolders: guestFolders,
      prePullFolderOwner: null,
      serverFolders: [],
    }),
    guestFolders,
  );

  assert.deepEqual(
    resolveGuestFolderMigration({
      isAccountSwitch: false,
      prePullFolders: guestFolders,
      prePullFolderOwner: null,
      serverFolders: [],
    }),
    [],
  );
  assert.deepEqual(
    resolveGuestFolderMigration({
      isAccountSwitch: true,
      prePullFolders: guestFolders,
      prePullFolderOwner: 'other-user',
      serverFolders: [],
    }),
    [],
  );
  assert.deepEqual(
    resolveGuestFolderMigration({
      isAccountSwitch: true,
      prePullFolders: guestFolders,
      prePullFolderOwner: null,
      serverFolders: [{ id: 'server' }],
    }),
    [],
  );
});


test('profile settings validate old rows, sync changes and clear on account switch', () => {
  const patch = resolveCloudMetadataPatch({ displayName: 'Ron', avatarColor: 'jade', coverPreset: 'honey', avatarPath: 'uid/avatar.webp' }, LOCAL, { isAccountSwitch: false });
  assert.equal(patch.displayName, 'Ron');
  assert.equal(patch.avatarColor, 'jade');
  assert.equal(patch.coverPreset, 'honey');
  assert.equal(patch.avatarPath, 'uid/avatar.webp');
  const invalid = resolveCloudMetadataPatch({ avatarColor: 'invalid', displayName: 'x'.repeat(50) }, LOCAL, { isAccountSwitch: false });
  assert.equal(invalid.avatarColor, 'blue');
  assert.equal(invalid.displayName?.length, 30);
});

test('legacy cloud script preferences never restore simplified characters', () => {
  assert.deepEqual(resolveCloudMetadataPatch({ characterPreference: 'simplified' }, LOCAL, { isAccountSwitch: false }), {});
  const patch = resolveCloudMetadataPatch({ characterPreference: 'simplified' }, LOCAL, { isAccountSwitch: true });
  assert.equal(patch.characterPreference, 'traditional');
});
