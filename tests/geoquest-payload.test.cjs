'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');

const read = file => readFileSync(join(__dirname, '../dist/assets/geoquest/editorial', file), 'utf8');
const load = file => JSON.parse(read('globe/' + file + '.json'));

test('all capital subsets and both island insets draw exactly the same paths as the full atlas', async () => {
  const source = read('mix-mail-v12.js');
  const full = load('geographic');
  const module = source.slice(source.indexOf('const cityColors'),source.indexOf('function cityFront')) +
    source.slice(source.indexOf('export async function contextMap'),source.indexOf('export function bindV12Review')).replace('export ', '');
  const api = vm.runInNewContext(module + '\n({cityPanel,contextMap})', {
    h: String, project: () => [0,0], worldWidth: 2060, worldHeight: 1008,
    region: async id => load('capital-regions/' + id),
  });
  const reference = vm.runInNewContext(module + '\ncontextMap', {h:String, region: async () => full});
  const places = load('countries');
  assert.equal(places.length, 195);
  for (const city of places) {
    const svg = data => api.cityPanel(city, data, true).match(/<svg class="city-region"[\s\S]*?<\/svg>/)[0];
    assert.equal(svg(load('capital-regions/' + city.id)), svg(full), city.id);
  }
  for (const id of ['irl', 'lca']) assert.equal(await api.contextMap(id), await reference(id), id);
});

test('compressed geography assets exactly reproduce their sources', () => {
  const {execFileSync} = require('node:child_process');
  execFileSync(process.execPath, [require.resolve('../scripts/build-geoquest-transfer.cjs'), '--check']);
});
