import { expect, test } from 'vitest';
import { pendingRequest } from './resolution.ts';

const event = (state: string, id = 'a') => ({
  type: 'RESOLUTION_REQUEST_' + state, details: { resolutionRequestId: id, description: 'Atención', reason: 'Alta' },
});

test.each(['APPROVED', 'REJECTED', 'CANCELLED'])('clears a request after %s', state => {
  expect(pendingRequest([event('SUBMITTED'), event(state)])).toBeUndefined();
});

test('retains the new request across unrelated events', () => {
  expect(pendingRequest([event('SUBMITTED'), event('REJECTED'), event('SUBMITTED', 'b'), event('CANCELLED')]))
    .toEqual({ id: 'b', description: 'Atención', reason: 'Alta' });
});
