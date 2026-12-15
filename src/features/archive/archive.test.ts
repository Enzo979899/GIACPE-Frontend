import { expect, test } from 'vitest';
import { eligible } from './archive.ts';

test('only discarded alerts can be archived directly', () => {
  expect(eligible('alerts', 'DISCARDED')).toBe(true);
  for (const status of ['PENDING', 'CONFIRMED', 'RESOLVED']) expect(eligible('alerts', status)).toBe(false);
});

test('active and unknown incident states fail closed', () => {
  expect(eligible('incidents', 'RESOLVED')).toBe(true);
  for (const status of ['OPEN', 'IN_PROGRESS', 'UNKNOWN']) expect(eligible('incidents', status)).toBe(false);
});
