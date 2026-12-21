import { describe, expect, it } from 'vitest';
import { readAiReport } from './videoAnalysis.ts';

describe('readAiReport', () => {
  it('reads Qwen reports without interpreting their text as markup', () => {
    const text = '<script>alert(1)</script>\nPosible incidente';
    expect(readAiReport(JSON.stringify({ contextDocuments: [{ documentType: 'qwen.context.es.v1',
      payload: { text, status: 'AVAILABLE' } }] }))).toEqual({ text, available: true, pending: false, suppressed: false });
  });

  it('supports existing reports and indicates when Qwen was unavailable', () => {
    expect(readAiReport(JSON.stringify({ contextDocuments: [{ documentType: 'qwen.context.es.v1',
      payload: { text: 'Informe anterior' } }] }))).toEqual({ text: 'Informe anterior', available: true, pending: false, suppressed: false });
    expect(readAiReport(JSON.stringify({ contextDocuments: [{ documentType: 'qwen.context.es.v1',
      payload: { text: '', status: 'UNAVAILABLE' } }] }))).toEqual({ text: '', available: false, pending: false, suppressed: false });
  });

  it('ignores malformed and unrelated results', () => {
    expect(readAiReport('not-json')).toBeNull();
    expect(readAiReport(JSON.stringify({ contextDocuments: [{ documentType: 'other', payload: { text: 'x' } }] }))).toBeNull();
    expect(readAiReport(null)).toBeNull();
  });

  it('marks pending review and suppressed alerts from the structured result', () => {
    const result = JSON.stringify({ alertDecision: 'PENDING_HUMAN_REVIEW', contextDocuments: [{
      documentType: 'qwen.context.es.v1', payload: { text: 'Informe incierto', status: 'AVAILABLE' },
    }] });
    expect(readAiReport(result)).toEqual({ text: 'Informe incierto', available: true, pending: true, suppressed: false });
    expect(readAiReport(JSON.stringify({ alertDecision: 'SUPPRESSED_BY_QWEN', contextDocuments: [{
      documentType: 'qwen.context.es.v1', payload: { text: 'Sin indicios', status: 'AVAILABLE' },
    }] }))).toEqual({ text: 'Sin indicios', available: true, pending: false, suppressed: true });
  });
});
