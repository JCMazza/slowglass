import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCorpus, unsupportedEntities } from './entities';

const user = {
  chapters: ['glp1'],
  profile: { name: 'Bea' },
  medicine: { medName: 'Mounjaro' },
  ledger: { dose_log: [{ id: 'd1', date: '2026-12-04', doseStep: '2.5mg', site: 'right-thigh' }] },
  notes: [{ id: 'n1', object: 'choir on Wednesday nights' }],
};
const chapters = { glp1: { ledger_kinds: ['dose_log'] } };

void test('SG-GPF-106 the corpus holds packed rows, derived weekdays and the session, and nothing else', () => {
  const corpus = buildCorpus({
    user,
    chapters,
    effectiveChapters: ['glp1'],
    session: ['Hi Hollis'],
    now: undefined,
  });
  assert.deepEqual(
    unsupportedEntities('Your last shot was on Friday, 2.5 mg, in the right thigh.', corpus),
    [],
  );
  assert.deepEqual(unsupportedEntities('Enjoy Mounjaro and choir on Wednesday.', corpus), []);
  assert.deepEqual(unsupportedEntities('Was it Tuesday? Maybe 5 mg?', corpus), ['Tuesday', '5 mg']);
});

void test('SG-GPF-106 with the chapter off, chapter rows and medicine are not grounding evidence', () => {
  const corpus = buildCorpus({ user, chapters, effectiveChapters: [], session: [], now: undefined });
  assert.deepEqual(unsupportedEntities('So, the Mounjaro on Friday, 2.5 mg.', corpus), [
    'Mounjaro',
    'Friday',
    '2.5 mg',
  ]);
});

void test('SG-GPF-106 sentence-initial words and Hollis vocabulary are not entities; mid-sentence names are', () => {
  const corpus = buildCorpus({
    user: undefined,
    chapters,
    effectiveChapters: [],
    session: [],
    now: '2026-12-07T09:30:00-06:00',
  });
  assert.deepEqual(
    unsupportedEntities('Good morning. I am Hollis, and this is Monday in December.', corpus),
    [],
  );
  assert.deepEqual(unsupportedEntities('Tell Anna I said hello. "Quite" right.', corpus), ['Anna']);
});
