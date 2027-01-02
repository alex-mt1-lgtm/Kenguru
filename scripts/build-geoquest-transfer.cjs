// Prepare the same JSON (including original whitespace) for static hosts.
'use strict';
const {gzipSync, gunzipSync} = require('node:zlib');
const {readFileSync, writeFileSync, mkdirSync, readdirSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');

const root = join(__dirname, '../dist/assets/geoquest');
for (const asset of ['assets/assets/traveler_mail/catalogue.json', 'assets/assets/challenges/catalog.json',
  'editorial/mail-atlas/layers.json', 'editorial/globe/geographic.json', 'editorial/flag-stories.json']) {
  const file = join(root, asset);
  const data = readFileSync(file);
  if (process.argv.includes('--check')) assert.deepEqual(gunzipSync(readFileSync(file + '.gz')), data, asset);
  else writeFileSync(file + '.gz', gzipSync(data, {level: 9}));
}

// A country can be owned by one packet and be a peer in several others.
// Check every occurrence before sharing its vertices. No rounding, clipping
// or conversion to a less detailed source is permitted here.
const read = file => JSON.parse(readFileSync(join(root, file)));
const folder = join(root, 'editorial/mail-atlas/outlines');
const check = process.argv.includes('--check');
// The hit test only needs one surface. Preserve every coordinate and run.
const {continents, oceanRows} = read('assets/assets/world.json');
for (const kind of ['continent', 'ocean']) {
  const file = 'assets/assets/world-' + kind + '.json';
  const layer = {land: [], continents: kind === 'continent' ? continents : {},
    oceanRows: kind === 'ocean' ? oceanRows : []};
  if (check) assert.deepEqual(read(file), layer, file);
  else writeFileSync(join(root, file), JSON.stringify(layer));
}
if (!check) mkdirSync(folder, {recursive: true});
const packs = 'assets/assets/traveler_mail_packs/';
const owners = read(packs + 'admission.json').owners;
const sources = {};
const shapes = new Map();
for (const path of ['assets/assets/traveler_mail_geo/south_asia_countries.json',
  'assets/assets/mail_redesign_probe/countries.geo.json',
  ...read(packs + 'manifest.json').packets.map(p => 'assets/' + p.geometryAsset)]) {
  const packet = read(path);
  for (const country of [...packet.countries, ...packet.contextCountries || []]) {
    const id = country.countryId;
    assert.match(id, /^[a-z]{3}$/);
    if (shapes.has(id)) assert.deepEqual(country.polygons, shapes.get(id).polygons, id);
    else {
      shapes.set(id, country);
      sources[id] = path;
    }
  }
}
assert.equal(shapes.size, 195);
assert.deepEqual([...shapes.keys()].sort(), Object.keys(owners).sort());
for (const [id, shape] of shapes) {
  const file = join(folder, id + '.json.gz');
  if (!check) writeFileSync(file, gzipSync(JSON.stringify(shape), {level: 9}));
  assert.deepEqual(JSON.parse(gunzipSync(readFileSync(file))), shape, id);
}
const sourceFile = join(folder, 'sources.json');
if (!check) writeFileSync(sourceFile, JSON.stringify(sources));
assert.deepEqual(JSON.parse(readFileSync(sourceFile)), sources);
assert.equal(readdirSync(folder).length, shapes.size + 1);

// Same path data as the dynamic renderer. No new cartographic source.
const {projectedPaths, openingRegions} = require(join(root, 'editorial/mail-map.js'));
const layers = read('editorial/mail-atlas/layers.json');
for (const region of openingRegions) {
  const choices = region.split('-').map(id => shapes.get(id));
  for (const [width, height] of [[510, 442], [856, 523]]) {
    const file = join(root, 'editorial/mail-atlas', region + '-' + width + '.json.gz');
    const paths = projectedPaths(choices, layers, width, height);
    if (!check) writeFileSync(file, gzipSync(JSON.stringify(paths), {level: 9}));
    assert.deepEqual(JSON.parse(gunzipSync(readFileSync(file))), paths, region);
  }
}
