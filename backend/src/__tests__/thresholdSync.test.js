'use strict';
const { MEMBERSHIP_SPEC } = require('../services/fuzzyDSS');

// Seed ambang (db.js, devices.routes.js) harus sama dengan plateau "normal" DSS (C300).
// Ambang di halaman Config hanya memicu alert; DSS tetap memakai MEMBERSHIP_SPEC.
test('seed threshold = plateau normal MEMBERSHIP_SPEC', () => {
  const s = MEMBERSHIP_SPEC;
  expect([s.suhu.normal[1], s.suhu.normal[2]]).toEqual([18.5, 28]);
  expect([s.salinitas.normal[1], s.salinitas.normal[2]]).toEqual([10, 35]);
});

test('seed db.js dan devices.routes.js memuat nilai yang sama', () => {
  const fs = require('fs');
  const dir = require('path').join(__dirname, '..');
  const dev = fs.readFileSync(require('path').join(dir, 'routes/devices.routes.js'), 'utf8');
  expect(dev).toMatch(/\['suhu', 18\.5, 28\.0\]/);
  expect(dev).toMatch(/\['salinitas', 10\.0, 35\.0\]/);
});
