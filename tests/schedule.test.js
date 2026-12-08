import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, daysBetween, isISODate, isWinter, intervalFor, completeTask, snoozeTask, nextDateForMonth, buildAgenda,
} from '../src/schedule.js';

test('addDays / daysBetween handle month, year and leap boundaries', () => {
  assert.equal(addDays('2026-01-30', 3), '2026-02-02');
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(daysBetween('2026-03-01', '2026-03-31'), 30);
});

test('isISODate rejects impossible dates', () => {
  assert.ok(isISODate('2026-02-28'));
  assert.ok(!isISODate('2026-02-30'));
  assert.ok(!isISODate('28/02/2026'));
});

test('winter is Dec–Feb in the north and Jun–Aug in the south', () => {
  assert.ok(isWinter('2026-12-10', 'north'));
  assert.ok(isWinter('2026-02-28', 'north'));
  assert.ok(!isWinter('2026-03-01', 'north'));
  assert.ok(isWinter('2026-07-01', 'south'));
  assert.ok(!isWinter('2026-01-15', 'south'));
});

test('intervalFor uses the winter interval only in winter and only when set', () => {
  const t = { interval_days: 3, winter_interval_days: 10 };
  assert.equal(intervalFor(t, '2026-06-01'), 3);
  assert.equal(intervalFor(t, '2026-01-15'), 10);
  assert.equal(intervalFor(t, '2026-01-15', 'south'), 3);
  assert.equal(intervalFor({ interval_days: 5 }, '2026-01-15'), 5);
  assert.equal(intervalFor({ interval_days: null }, '2026-01-15'), null);
});

test('completing counts from the day it was actually done', () => {
  const t = { interval_days: 3, next_due: '2026-06-01' };
  assert.deepEqual(completeTask(t, '2026-06-04'), { last_done: '2026-06-04', next_due: '2026-06-07' });
  assert.deepEqual(completeTask(t, '2026-05-30'), { last_done: '2026-05-30', next_due: '2026-06-02' });
});

test('one-off tasks finish when completed', () => {
  assert.deepEqual(completeTask({ interval_days: null }, '2026-06-04'), { last_done: '2026-06-04', next_due: null });
});

test('snooze counts from today when the task is overdue, otherwise from its due date', () => {
  assert.equal(snoozeTask({ next_due: '2026-06-01' }, 1, '2026-06-05').next_due, '2026-06-06');
  assert.equal(snoozeTask({ next_due: '2026-06-10' }, 2, '2026-06-05').next_due, '2026-06-12');
});

test('nextDateForMonth finds the next occurrence and shifts for the southern hemisphere', () => {
  assert.equal(nextDateForMonth(2, '2026-12-08'), '2027-02-01');
  assert.equal(nextDateForMonth(12, '2026-12-08'), '2026-12-08');
  assert.equal(nextDateForMonth(8, '2026-03-15'), '2026-08-01');
  assert.equal(nextDateForMonth(2, '2026-03-15', 'south'), '2026-08-01'); // Feb north ≈ Aug south
});

test('buildAgenda groups overdue, today and upcoming within the horizon', () => {
  const tasks = [
    { id: 1, next_due: '2026-06-01' },
    { id: 2, next_due: '2026-06-05' },
    { id: 3, next_due: '2026-06-08' },
    { id: 4, next_due: '2026-06-30' },
    { id: 5, next_due: null },
  ];
  const a = buildAgenda(tasks, '2026-06-05', 7);
  assert.deepEqual(a.overdue.map((t) => t.id), [1]);
  assert.equal(a.overdue[0].daysOverdue, 4);
  assert.deepEqual(a.dueToday.map((t) => t.id), [2]);
  assert.deepEqual(a.upcoming.map((t) => t.id), [3]);
  assert.equal(a.upcoming[0].inDays, 3);
});
