import { drawClimate, drawInvestigation, drawRegionalTerrain, investigations, regionalPath } from './atlas-regions.js';
import { continents, oceans, ranges, seas, voyageInfo } from './atlas-labels.js';

const politicalColors = [
  '#d9ab91', '#a8c9a0', '#e2cb8f', '#c3b6cb', '#9dc2ba', '#d4bc9d', '#e1b3b4', '#bfd0a4', '#b1c1d5',
];
const ocean = '#a0c1d0';
const fmt = new Intl.NumberFormat('ru-RU');
export const asset = name => new URL(name, import.meta.url).href;
export const clamp = (value, lower, upper) => Math.max(lower, Math.min(upper, value));
export const wrapLongitude = lon => ((lon + 180) % 360 + 360) % 360 - 180;

function polygon([box, path, area]) {
  return { box, path: new Path2D(path), area };
}

export function prepareGeography(data) {
  const countries = data.countries.map(([id, name, center, rank, color, parts]) => ({
    id, name, center, rank, color: politicalColors[(color - 1) % politicalColors.length],
    parts: parts.map(polygon), area: parts[0][2],
  })).sort((a, b) => b.area - a.area);
  const countryIndex = new Map();
  for (const country of countries) if (!countryIndex.has(country.id)) countryIndex.set(country.id, country);
  return {
    ...data,
    countries,
    countryIndex,
    disputed: data.disputed.map(polygon),
    rivers: data.rivers.map(([name, center, rank, parts]) => ({ name, center, rank, parts: parts.map(polygon) })),
    lakes: data.lakes.map(([name, center, rank, parts]) => ({ name, center, rank, parts: parts.map(polygon) })),
  };
}

export function projection({ width, height, zoom, lon, lat, regionalAspect }) {
  const sx = width / 360 * zoom;
  const sy = regionalAspect ? sx / regionalAspect : height / 180 * zoom;
  return {
    width, height, sx, sy, lat, lon, zoom,
    x: value => width / 2 + (value - lon) * sx,
    y: value => height / 2 - (value - lat) * sy,
    nearest: value => lon + wrapLongitude(value - lon),
    geo: (x, y) => [wrapLongitude(lon + (x - width / 2) / sx), lat - (y - height / 2) / sy],
    bounds: [lon - width / (2 * sx), lat - height / (2 * sy), lon + width / (2 * sx), lat + height / (2 * sy)],
  };
}

function visible([west, south, east, north], [left, bottom, right, top], shift = 0) {
  return east + shift >= left && west + shift <= right && north >= bottom && south <= top;
}

export function pickCountry(geo, countryInfo, ctx, lon, lat, view) {
  if (!geo) return null;
  // The marker keeps microstates selectable even when their boundary is subpixel.
  if (view.zoom >= 2.8) {
    const candidates = geo.countries.filter(country => country.area < 0.13 && countryInfo.has(country.id));
    for (const country of candidates) {
      const [x, y] = country.center;
      if (Math.hypot(wrapLongitude(x - lon) * view.sx, (y - lat) * view.sy) < 5) return country;
    }
  }
  for (let i = geo.countries.length - 1; i >= 0; i--) {
    const country = geo.countries[i];
    if (country.parts.some(part => visible(part.box, [lon, lat, lon, lat]) && ctx.isPointInPath(part.path, lon, -lat, 'evenodd'))) {
      return country;
    }
  }
  return null;
}

export function requestImage(pool, name, update, onError) {
  if (!pool.has(name)) {
    const img = new Image();
    pool.set(name, img);
    img.onload = update;
    img.onerror = onError ?? (() => {});
    img.src = asset(name);
  }
  const img = pool.get(name);
  return img.complete && img.naturalWidth ? img : null;
}

function drawTerrain(ctx, atlas, view, shift) {
  const base = requestImage(atlas.images, 'terrain.webp', atlas.queue);
  const { x, y, sx, sy, zoom, bounds } = view;
  if (base) ctx.drawImage(base, x(shift - 180), y(90), sx * 360, sy * 180);
  if (zoom >= 2.35 && (atlas.mode === 'physical' || atlas.theme)) {
    for (let ix = 0; ix < 6; ix++) {
      for (let iy = 0; iy < 3; iy++) {
        const left = -180 + ix * 60;
        const top = 90 - iy * 60;
        if (!visible([left, top - 60, left + 60, top], bounds, shift)) continue;
        const tile = requestImage(atlas.images, `terrain-${ix}-${iy}.webp`, atlas.queue);
        if (tile) ctx.drawImage(tile, x(left + shift), y(top), sx * 60, sy * 60);
      }
    }
  }
  if (!atlas.theme && atlas.mode === 'physical') drawRegionalTerrain(ctx,atlas,view,shift);
}

function drawGrid(ctx, view, theme) {
  const { width, height, x, y, bounds, zoom } = view;
  const step = zoom >= 6 ? 10 : zoom >= 2.6 ? 15 : 30;
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#365b632a';
  ctx.beginPath();
  for (let lon = Math.ceil(bounds[0] / step) * step; lon <= bounds[2]; lon += step) {
    const u = x(lon);
    ctx.moveTo(u, 0);
    ctx.lineTo(u, height);
  }
  for (let lat = Math.ceil(bounds[1] / step) * step; lat <= bounds[3]; lat += step) {
    if (lat === 0 || Math.abs(lat) >= 90) continue;
    const v = y(lat);
    ctx.moveTo(0, v);
    ctx.lineTo(width, v);
  }
  ctx.stroke();
  ctx.setLineDash([3, 5]);
  ctx.strokeStyle = '#294f5e63';
  ctx.beginPath();
  for (const lat of theme === 'climate' ? [0, -23.436, 23.436, -66.564, 66.564] : [0]) {
    const v = y(lat);
    ctx.moveTo(0, v);
    ctx.lineTo(width, v);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawLand(ctx, atlas, view, shift, strokeWidth) {
  const { geo, mode, theme, hover, selected } = atlas;
  if (!geo) return;
  const political = mode === 'political' && !theme;
  const climateBorders = atlas.guide && theme === 'climate' && atlas.region === 'africa';
  const details = view.zoom > 1.85;
  const visibleCountries = [];
  ctx.lineJoin = 'round';
  ctx.lineWidth = climateBorders ? 2.4 / view.sx : strokeWidth;
  ctx.strokeStyle = climateBorders ? '#fff8e2b0' : political ? '#29494180' : '#41545864';
  const showBorder = (country, part) => (political || details || country.area > 12) && part.area * view.sx * view.sy > 2;
  for (const country of geo.countries) {
    let parts = country.parts;
    if (atlas.region === 'tokyo' && country.id === 'jpn') {
      const path=regionalPath('honshu',atlas.queue);
      if (path) parts=[{...parts[0],path},...parts.slice(1)];
    }
    parts = parts.filter(({ box }) => visible(box, view.bounds, shift));
    if (!parts.length) continue;
    visibleCountries.push([country, parts]);
    ctx.fillStyle = country.id === 'ata' ? '#eff0eb' : country.color;
    for (const part of parts) {
      if (political) {
        ctx.globalAlpha = .82;
        ctx.fill(part.path, 'evenodd');
        ctx.globalAlpha = 1;
      }
      if (showBorder(country, part)) ctx.stroke(part.path);
    }
  }
  // Lay all the pale outlines first so that neighbouring countries share a crisp edge.
  if (climateBorders) {
    ctx.lineWidth = 1.05 / view.sx;
    ctx.strokeStyle = '#30494b';
    for (const [country, parts] of visibleCountries) {
      for (const part of parts) if (showBorder(country, part)) ctx.stroke(part.path);
    }
    ctx.lineWidth = strokeWidth;
  }

  if (atlas.enabled.has('water')) {
    ctx.strokeStyle = theme ? '#436d9fba' : '#4a81a69e';
    for (const river of geo.rivers) {
      if (!details && river.rank > 3) continue;
      ctx.lineWidth = strokeWidth * (river.rank <= 2 ? 1.28 : .8);
      for (const part of river.parts) if (visible(part.box, view.bounds, shift)) ctx.stroke(part.path);
    }
    ctx.fillStyle = '#a0bfd0';
    for (const lake of geo.lakes) {
      if (atlas.region==='danube' && lake.name==='Балатон') continue;
      if (!details && lake.rank > 4) continue;
      for (const part of lake.parts) if (visible(part.box, view.bounds, shift)) ctx.fill(part.path, 'evenodd');
    }
  }

  ctx.lineWidth = strokeWidth * 1.4;
  ctx.strokeStyle = '#6b484aac';
  ctx.setLineDash([strokeWidth * 2.2, strokeWidth * 2.7]);
  for (const part of geo.disputed) if (visible(part.box, view.bounds, shift)) ctx.stroke(part.path);
  ctx.setLineDash([]);
  for (const [country, parts] of visibleCountries) {
    if (country.id !== selected && country.id !== hover) continue;
    const active = country.id === selected;
    ctx.fillStyle = active ? '#e5a75085' : '#fff4d95e';
    ctx.strokeStyle = active ? '#854623' : '#476451';
    ctx.lineWidth = strokeWidth * (active ? 2.9 : 2.2);
    for (const part of parts) {
      ctx.fill(part.path, 'evenodd');
      ctx.stroke(part.path);
    }
  }
}

function drawTracks(ctx, atlas, view) {
  const { tracks, trackBranches, activeRoute } = atlas;
  if (!atlas.enabled.has('voyages')) return;
  const routeIds = Object.keys(tracks).filter(id => !activeRoute || activeRoute === id);
  for (const id of routeIds) {
    const points = tracks[id];
    if (points.length < 2) continue;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    const branches = activeRoute ? trackBranches[id] ?? [] : [];
    for (const path of [points, ...branches]) {
      const position = path.reduce((out, [lon, lat]) => {
        const previous = out.at(-1)?.[0];
        out.push([previous == null ? view.nearest(lon) : previous + wrapLongitude(lon - previous), lat]);
        return out;
      }, []);
      for (const shift of [-720, -360, 0, 360, 720]) {
        position.forEach(([lon, lat], i) => {
          ctx[i ? 'lineTo' : 'moveTo'](view.x(lon + shift), view.y(lat));
        });
      }
    }
    ctx.strokeStyle = '#fff8e4cf';
    ctx.lineWidth = activeRoute ? 5 : 3.6;
    ctx.stroke();
    ctx.lineWidth = activeRoute ? 2.8 : 1.65;
    ctx.strokeStyle = voyageInfo[id]?.[0] ?? '#675076';
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (activeRoute) {
      for (const [lon, lat] of [points[0], points.at(-1)]) {
        ctx.beginPath();
        ctx.arc(view.x(view.nearest(lon)), view.y(lat), 3.8, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
        ctx.strokeStyle = '#fff8e4';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
}

function makeLabels(ctx, view) {
  const { width, height, nearest, x, y } = view;
  const claimed = [[width - 51, 0, width, 182], [0, height - 48, 110, height]];
  const hits = [];
  function add(lon, lat, text, options = {}) {
    if (!text) return false;
    const { font = '600 12px Spectral, Georgia, serif', color = '#294946',
      halo = '#f8f6e8dc', side = 'center', dy = 0, essential = false } = options;
    const px = x(nearest(lon));
    const py = y(lat) + dy;
    ctx.font = font;
    ctx.textAlign = side;
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width;
    const left = px - (side === 'left' ? 0 : w / 2);
    const box = [left - 4, py - 8, left + w + 4, py + 8];
    if (box[0] < 5 || box[1] < 5 || box[2] > width - 5 || box[3] > height - 5) return false;
    if (!essential && claimed.some(([a, b, c, d]) => box[0] < c && box[1] < d && box[2] > a && box[3] > b)) return false;
    ctx.lineWidth = 2.75;
    ctx.strokeStyle = halo;
    ctx.lineJoin = 'round';
    ctx.fillStyle = color;
    ctx.strokeText(text, px, py);
    ctx.fillText(text, px, py);
    claimed.push(box);
    return true;
  }
  function point(lon, lat, type, text, id = null) {
    const px = x(nearest(lon));
    const py = y(lat);
    const mini = type === 'minor';
    if (px < 3 || py < 3 || px > width - 3 || py > height - 3) return;
    if (px > width - 50 && py < 182) return;
    ctx.beginPath();
    if (type === 'peak') {
      ctx.moveTo(px, py - 4.1);
      ctx.lineTo(px + 4.3, py + 3.5);
      ctx.lineTo(px - 4.3, py + 3.5);
      ctx.closePath();
      ctx.fillStyle = '#6b4935';
    } else if (type === 'capital') {
      ctx.moveTo(px, py - 4.6);
      ctx.lineTo(px + 4.6, py);
      ctx.lineTo(px, py + 4.6);
      ctx.lineTo(px - 4.6, py);
      ctx.closePath();
      ctx.fillStyle = '#884222';
    } else {
      ctx.arc(px, py, mini ? 2.15 : 2.7, 0, Math.PI * 2);
      ctx.fillStyle = mini ? '#3b6052' : '#173f45';
    }
    ctx.strokeStyle = '#fff9e9';
    ctx.lineWidth = .85;
    ctx.fill();
    ctx.stroke();
    if (text) hits.push({ px, py, text, id });
  }
  return { add, point, hits };
}

function drawNames(ctx, atlas, view) {
  const { geo, mode, theme, selected, enabled, countryInfo } = atlas;
  const { zoom, sx } = view;
  const { add, point, hits } = makeLabels(ctx, view);
  const regional = atlas.guide && investigations[atlas.region];
  if (regional && view.zoom > 1.01 && Math.abs(view.lon-regional.camera[0]) < 100 &&
    Math.abs(view.lat-regional.camera[1]) < 90/view.zoom + 12) {
    if (enabled.has('peaks')) {
      for (const [name,lon,lat,height,rank] of geo?.peaks ?? []) {
        if (rank > (view.zoom >= 6 ? 9 : 5)) continue;
        point(lon,lat,'peak',`${name} · ${fmt.format(height)} м`);
        if (view.zoom > 4) add(lon,lat,name,{color:'#684935',dy:-10});
      }
    }
    if (enabled.has('cities')) {
      const named = atlas.region === 'danube' ? ['aut','svk','hun'] : atlas.region === 'tokyo' ? ['jpn'] : [];
      for (const c of countryInfo.values()) {
        if (!Number.isFinite(c.lon) || !Number.isFinite(c.lat) || !c.capital) continue;
        point(c.lon,c.lat,'capital',`${c.capital} · ${c.name}`,c.id);
        if (!named.includes(c.id)) add(c.lon,c.lat,c.capital,{color:'#813c23',dy:-10});
      }
    }
    return hits;
  }
  const compact = view.width < 560;
  const oceanFont = `italic 600 ${compact ? 10 : 14}px Spectral, Georgia, serif`;
  if (zoom < 3.1) {
    for (const [lon, lat, text] of oceans) add(lon, lat, text, { font: oceanFont, color: '#245368', halo: '#c8dce67d' });
  }
  if (zoom < 1.75 && mode === 'physical' && !theme) {
    for (const [lon, lat, text] of continents) add(lon, lat, text.toUpperCase(), {
      font: `600 ${compact ? 9 : 15}px Spectral, Georgia, serif`, color: '#2c4840', halo: '#f3f1ddba',
    });
  }
  if (zoom >= 1.7) {
    for (const [lon, lat, text] of seas) add(lon, lat, text, { font: oceanFont, color: '#235770', halo: '#d9e9efae' });
  }
  if (enabled.has('peaks') && !theme) {
    for (const [lon, lat, text, minZoom] of ranges) {
      if (zoom >= minZoom) add(lon, lat, text, { font: 'italic 600 12px Spectral, Georgia, serif', color: '#624b3c' });
    }
  }
  if (!geo) return [];
  const country = geo.countryIndex.get(selected);
  if (country) {
    const [lon, lat] = country.center;
    const name = countryInfo.get(selected)?.name ?? country.name;
    add(lon, lat, name, { font: '600 15px Spectral, Georgia, serif', color: '#6a3520', essential: true, dy: -11 });
    point(lon, lat, 'minor', name, selected);
  }
  if (mode === 'political' || zoom >= 2.25) {
    for (const country of geo.countries) {
      const [lon, lat] = country.center;
      if (country.id === selected || geo.countryIndex.get(country.id) !== country) continue;
      const name = countryInfo.get(country.id)?.name ?? country.name;
      if (zoom >= 2.8 && country.area < .13 && countryInfo.has(country.id)) point(lon, lat, 'minor', name, country.id);
      if (country.area * sx * view.sy < (compact ? 420 : 480)) continue;
      add(lon, lat, name, { color: '#1d392f' });
    }
  }
  if (enabled.has('water') && zoom >= 1.8) {
    const maxRank = zoom >= 5 ? 9 : zoom >= 3 ? 5 : 2;
    for (const body of [...geo.lakes, ...geo.rivers]) {
      if (body.rank > maxRank || !body.center.length) continue;
      add(...body.center, body.name, { font: 'italic 600 11px Spectral, Georgia, serif', color: '#296487' });
    }
  }
  if (enabled.has('peaks')) {
    const maxRank = zoom >= 6 ? 9 : zoom >= 3 ? 5 : zoom >= 1.55 ? 3 : 2;
    for (const [name, lon, lat, height, rank] of geo.peaks) {
      if (rank > maxRank) continue;
      point(lon, lat, 'peak', `${name} · ${fmt.format(height)} м`);
      if (zoom > 3.2) add(lon, lat, name, { color: '#684935', dy: -10 });
    }
  }
  if (enabled.has('cities')) {
    const popMin = zoom >= 7 ? 110000 : zoom >= 3 ? 650000 : zoom >= 1.8 ? 1800000 : 3600000;
    for (const c of countryInfo.values()) {
      if (!Number.isFinite(c.lon) || !Number.isFinite(c.lat) || !c.capital) continue;
      if (zoom < 1.8 && c.population < 3500000 && c.id !== selected) continue;
      point(c.lon, c.lat, 'capital', `${c.capital} · ${c.name}`, c.id);
      add(c.lon, c.lat, c.capital, { font: '600 11px Spectral, Georgia, serif', color: '#813c23', dy: -10 });
    }
    for (const [name, lon, lat, pop] of geo.cities) {
      if (pop < popMin) break;
      point(lon, lat, 'city', name);
      if (zoom >= 1.9 || pop >= 8000000) add(lon, lat, name, { font: '600 11px Spectral, Georgia, serif', dy: -8 });
    }
  }
  return hits;
}

export function renderScene(atlas) {
  const { ctx, state, pixelRatio, mode, theme, images } = atlas;
  const view = projection(state);
  const { width, height, x, y, sx, sy, bounds } = view;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.fillStyle = atlas.guide && theme === 'climate' ? '#b9dce5' : ocean;
  ctx.fillRect(0, 0, width, height);
  const shifts = [-360, 0, 360].filter(shift => visible([-180, -90, 180, 90], bounds, shift));
  for (const shift of shifts) {
    if (!atlas.guide || theme !== 'climate') drawTerrain(ctx, atlas, view, shift);
    if (theme) {
      const image = requestImage(images, `${theme}.webp`, atlas.queue);
      if (image && atlas.guide && theme === 'climate') drawClimate(ctx,image,view,shift);
      else if (image) {
        ctx.globalAlpha = .91;
        ctx.drawImage(image, x(shift - 180), y(90), sx * 360, sy * 180);
        ctx.globalAlpha = 1;
      }
    }
    ctx.save();
    ctx.translate(x(shift), y(0));
    ctx.scale(sx, sy);
    drawLand(ctx, atlas, view, shift, (mode === 'political' ? .75 : .62) / sx);
    ctx.restore();
  }
  if (!(atlas.guide && atlas.region)) drawGrid(ctx, view, theme);
  drawTracks(ctx, atlas, view);
  atlas.hits = atlas.customLabels ? [] : drawNames(ctx, atlas, view);
  if (atlas.guide) drawInvestigation(ctx,atlas,view);
  if (atlas.customLabels) atlas.customLabels(ctx,view);
  return view;
}
