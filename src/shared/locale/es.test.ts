import { describe, expect, it } from 'vitest';
import { aiReportEs, detectionCode, detectionLabel, operationalTextEs } from './es.ts';

describe('visible Spanish terminology', () => {
  it('keeps API codes while showing detection names', () => {
    expect(detectionLabel('GUN')).toBe('Arma');
    expect(detectionLabel('SMOKE')).toBe('Humo');
    expect(detectionCode('pistola')).toBe('GUN');
    expect(detectionCode('humo')).toBe('SMOKE');
  });

  it('formats historical AI report codes and notifications in Spanish', () => {
    expect(aiReportEs('VALORACIÓN: POSIBLE_INCIDENTE\nTIPOS_CONFIRMADOS: GUN'))
      .toBe('VALORACIÓN: Posible incidencia\nTipos confirmados: Arma');
    expect(operationalTextEs('New alert: GUN (HIGH)'))
      .toBe('Nueva alerta: Arma (prioridad alta)');
    expect(operationalTextEs('Detection updated: SMOKE')).toBe('Detección actualizada: Humo');
    expect(aiReportEs('SITUACIÓN GENERAL: The person has a gun'))
      .toBe('SITUACIÓN GENERAL: Descripción anterior no disponible en español.');
  });
});
