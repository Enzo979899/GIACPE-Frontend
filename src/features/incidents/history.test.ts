import { expect, test } from 'vitest';
import { actionName, historyDetails } from './history.ts';

test('communication gaps are explicit and unknown actions remain identifiable', () => {
  expect(actionName('PERDIDA_DE_COMUNICACION')).toContain('Seguimiento incompleto');
  expect(actionName('NUEVO_EVENTO')).toBe('NUEVO EVENTO');
});

test('only meaningful display fields are included', () => {
  expect(historyDetails({ cause: null, reason: ' ', description: 'Revisión', internal: 'x' }))
    .toEqual(['Descripción: Revisión']);
});
