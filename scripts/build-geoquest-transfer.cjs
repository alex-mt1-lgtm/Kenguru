// Prepare the same JSON (including original whitespace) for static hosts.
'use strict';
const {gzipSync, gunzipSync} = require('node:zlib');
const {readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');

const root = join(__dirname, '../dist/assets/geoquest');
for (const asset of ['assets/assets/traveler_mail/catalogue.json', 'assets/assets/challenges/catalog.json',
  'editorial/mail-atlas/layers.json']) {
  const file = join(root, asset);
  const data = readFileSync(file);
  if (process.argv.includes('--check')) assert.deepEqual(gunzipSync(readFileSync(file + '.gz')), data, asset);
  else writeFileSync(file + '.gz', gzipSync(data, {level: 9}));
}
