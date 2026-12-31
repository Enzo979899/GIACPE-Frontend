import { expect, test } from 'vitest';
import { allowed, type Incident } from './incidents.ts';

const open: Incident = { id: 'i', alertId: 'a', status: 'OPEN', responsibleOfficerId: null, aiReport: null };
const assigned: Incident = { ...open, status: 'IN_PROGRESS', responsibleOfficerId: 'one' };

test('only open incidents can be activated, even without an officer', () => {
  expect(allowed(open, { action: 'activate' })).toBe(true);
  expect(allowed(assigned, { action: 'activate' })).toBe(false);
});

test('first assignment requires an officer and no current assignment', () => {
  expect(allowed(open, { action: 'assign', officerId: '' })).toBe(false);
  expect(allowed(open, { action: 'assign', officerId: 'one' })).toBe(true);
  expect(allowed(assigned, { action: 'assign', officerId: 'two' })).toBe(false);
  expect(allowed(open, { action: 'remove' })).toBe(false);
});

test('only a different officer can replace the current one', () => {
  expect(allowed(assigned, { action: 'reassign', officerId: 'one' })).toBe(false);
  expect(allowed(assigned, { action: 'reassign', officerId: 'two' })).toBe(true);
  expect(allowed(assigned, { action: 'remove' })).toBe(true);
});

test('resolved incidents are read only', () => {
  const resolved: Incident = { ...assigned, status: 'RESOLVED' };
  expect(allowed(resolved, { action: 'remove' })).toBe(false);
  expect(allowed(resolved, { action: 'reassign', officerId: 'two' })).toBe(false);
  expect(allowed(resolved, { action: 'activate' })).toBe(false);
});
