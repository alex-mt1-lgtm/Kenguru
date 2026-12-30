// Run the browser's Dart asset validators in Node, with no player storage.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../dist/assets/geoquest/assets');
const index = path.join(root, 'assets/traveler_mail_packs/admission.json');
globalThis.self = globalThis;
globalThis.geoAsset = name => fs.promises.readFile(path.join(root, name), 'utf8');
process.exitCode = 1; // fail if a future was abandoned before saveIndex
globalThis.saveIndex = json => {
  if (process.argv.includes('--check')) require('node:assert/strict').equal(fs.readFileSync(index, 'utf8'), json);
  else fs.writeFileSync(index, json);
  process.exitCode = 0;
};
require(path.resolve(process.argv[2]));
