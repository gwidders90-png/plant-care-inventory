import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyCare, mergeImport, applyEdits, parseCare } from '../src/care-profile.js';

const imported = (fields, source = 'Library') => ({ source, sourceUrl: 'https://example.org', id: 'x', fields });

test('import fills fields and records the source of each', () => {
  const { care, changed } = mergeImport(emptyCare(), imported({ watering: 'Low', light: 'Full sun', bogus: 'ignored', soil: '  ' }));
  assert.deepEqual(changed.sort(), ['light', 'watering']);
  assert.deepEqual(care.fields.watering, { value: 'Low', source: 'Library', sourceUrl: 'https://example.org', edited: false });
  assert.equal(care.fields.bogus, undefined);
  assert.equal(care.importedFrom.length, 1);
});

test('user edits survive re-import unless overwrite is chosen', () => {
  let { care } = mergeImport(emptyCare(), imported({ watering: 'Low' }));
  care = applyEdits(care, { watering: 'Every 10 days in my sandy soil' });
  assert.equal(care.fields.watering.edited, true);
  assert.equal(care.fields.watering.source, 'You');

  const again = mergeImport(care, imported({ watering: 'High' }, 'Other'));
  assert.equal(again.care.fields.watering.value, 'Every 10 days in my sandy soil');
  assert.deepEqual(again.kept, ['watering']);

  const forced = mergeImport(care, imported({ watering: 'High' }, 'Other'), { overwrite: true });
  assert.equal(forced.care.fields.watering.value, 'High');
});

test('non-edited fields are refreshed by a later import from another source', () => {
  let { care } = mergeImport(emptyCare(), imported({ description: 'A' }, 'S1'));
  ({ care } = mergeImport(care, imported({ description: 'B' }, 'S2')));
  assert.equal(care.fields.description.value, 'B');
  assert.equal(care.importedFrom.length, 2);
});

test('clearing a field with an empty edit removes it; parseCare tolerates bad JSON', () => {
  const { care } = mergeImport(emptyCare(), imported({ soil: 'Loam' }));
  assert.equal(applyEdits(care, { soil: '' }).fields.soil, undefined);
  assert.deepEqual(parseCare('not json'), emptyCare());
});
