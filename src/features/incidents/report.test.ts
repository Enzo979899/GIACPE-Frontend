import { expect, test } from 'vitest';
import { incidentId, reportContent } from './report.ts';

test('preserves paragraphs and strips surrounding whitespace', () => {
  expect(reportContent('  Inicio\n\nFin  ')).toBe('Inicio\n\nFin');
});

test('rejects blank content and null characters', () => {
  expect(reportContent(' \n ')).toBe('');
  expect(reportContent('a\0b')).toBe('');
});

test('accepts only complete incident identifiers for lookup', () => {
  const id = 'aabbccdd-1234-4321-9999-012345678901';
  expect(incidentId(' ' + id.toUpperCase())).toBe(id);
  expect(incidentId(id.slice(0, 8))).toBe('');
});
