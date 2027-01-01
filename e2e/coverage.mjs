import { execFileSync } from 'node:child_process';
import { strict as assert } from 'node:assert';

// Acceptance criteria are exercised by the named Playwright scenarios.
const cases = {
  2: ['locates the selected camera', 'marker access'],
  3: ['filters preserve global counts', 'active attention excludes'],
  4: ['administrator enrolls an account', 'global administrator manages plans', 'navigation marks'],
  5: ['alert review: confirmation', 'incident clip loads'],
  6: ['central activates, assigns', 'officer resubmits', 'central completes a report'],
  7: ['filters preserve global counts', 'mobile inbox', 'locates the selected camera'],
  8: ['administrator enrolls an account', 'restores a signed-in session', 'denied restoration'],
  9: ['global administrator manages plans', 'admin associates, replaces'],
  10: ['incident evidence retries', 'incident clip loads'],
  11: ['alert review: confirmation without evidence', 'alert review: discard'],
  12: ['central activates, assigns', 'external removal invalidates'],
  13: ['officer resubmits', 'Aprobar solicitud', 'Rechazar solicitud', 'Cierre excepcional'],
  14: ['central completes a report', 'admin archives incidents'],
  15: ['filters preserve global counts', 'mobile inbox'],
  16: ['upload and first publication', 'locates the selected camera'],
  17: ['alert review opens a capture', 'mobile officer requests clip'],
  18: ['alert review: confirmation', 'reopening the active alert'],
  19: ['central activates, assigns', 'officer uses only the scoped list'],
  20: ['assigned officer sees recovered detections'],
  21: ['central completes a report', 'looks up a completed report'],
  22: ['filters preserve global counts', 'officer can clear a camera filter'],
  23: ['fixed navigation and filters', 'automatic refresh keeps filters', 'refreshes an open inbox'],
  24: ['upload and first publication', 'review reports activation conflicts'],
  25: ['repositions a camera proportionally', 'places a camera on a published plan'],
  26: ['locates the selected camera', 'partial failures retain stale data'],
  27: ['restores a signed-in session', 'expired inbox session', 'automatic refresh keeps filters'],
  28: ['administrator enrolls an account', 'external removal invalidates'],
  29: ['global administrator manages plans'],
  30: ['global administrator manages plans', 'manager can view plans'],
  31: ['review proposes a plan', 'GLOBAL_ADMIN consults, assigns', 'MANAGER consults, assigns'],
  32: ['admin associates, replaces'],
  33: ['deleted camera history', 'analysis keeps the historical camera id', 'admin creates a camera in a plan, changes its status and deletes it from the catalogue'],
  34: ['alert review: confirmation'],
  35: ['alert review: discard'],
  36: ['alert review: confirmation without evidence', 'alert review: discard'],
  37: ['central activates, assigns'],
  38: ['Reasignar refreshes requests', 'Retirar asignación refreshes requests'],
  39: ['officer resubmits'],
  40: ['Aprobar solicitud', 'central completes a report'],
  41: ['officer resubmits', 'Rechazar solicitud'],
  42: ['Cierre excepcional', 'denied exceptional closure'],
  43: ['admin archives alerts', 'admin archives incidents', 'has scoped read-only history'],
};
const browser = execFileSync('node_modules/.bin/playwright', ['test', '--list'], { encoding: 'utf8' });
const unit = execFileSync('node_modules/.bin/vitest', ['list', 'src'], { encoding: 'utf8' });
for (let id = 2; id <= 43; id++) {
  assert.ok(cases[id]?.length, 'Falta historia ' + id);
  for (const name of cases[id]) assert.ok((browser + unit).includes(name), id + ': ' + name);
}
console.log('42 historias enlazadas a escenarios existentes.');
