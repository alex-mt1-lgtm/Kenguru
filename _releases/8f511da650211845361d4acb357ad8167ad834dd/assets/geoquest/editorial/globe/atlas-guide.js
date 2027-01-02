import { escape as h, flagPath } from '../data-service.js';
import { basemaps, legend } from './atlas-labels.js';
import { investigations, paintTokyoBay } from './atlas-regions.js';

const paths = {
  search: '<circle cx="10" cy="10" r="6.8"/><path d="M15 15l6 6"/>',
  close: '<path d="M5 5l14 14M5 19L19 5"/>',
  compare: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  down: '<path d="M6 9l6 6 6-6"/>', right:'<path d="M9 6l6 6-6 6"/>',
  center: '<circle cx="12" cy="12" r="6.8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>',
  clear: '<path d="M3 9a9 9 0 1 1 1 9M3 4v5h5"/>',
  water: '<path d="M2 7q3-3 7 0t7 0 6 0 M2 12q3-3 7 0t7 0 6 0 M2 17q3-3 7 0t7 0 6 0"/>',
  peaks: '<path d="M2 20L12 3l10 17zM8 11l3 2 3-3 3 2"/>',
  cities: '<path fill="currentColor" d="M4 12L12 4l8 8-8 8z"/>',
  voyages: '<circle cx="5" cy="17" r="2.5"/><path d="M7.5 17H10a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h12M17 2l4 3-4 3"/>',
  world: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
};
const icon = (id,size=19) => `<svg width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">${paths[id]}</svg>`;
const normalize = value => value.toLocaleLowerCase('ru').trim().replaceAll('ё','е');
const heightLegend = `<div class="wa-height-guide"><b>Высота, м</b><div>${['0','200','500','1 000','2 000','4 000+'].map(m=>`<span>${m}</span>`).join('')}</div></div>`;
const countriesPanel = atlas => atlas.closest('geo-guide')?.querySelector(':scope > aside');
const showCountries = atlas => {
  const panel = countriesPanel(atlas);
  if (panel) {
    panel.hidden = false;
    panel.scrollIntoView({ block:'nearest' });
  }
};
const links = Object.entries(investigations).map(([key,{name}]) => `<a href="#/atlas/globe/${key}">${key === 'tokyo' ? 'Токио и залив' : name}</a>`).join('');

function taskCard(scene) {
  if (!scene) return '';
  return `<h3>${scene.name}</h3><p>${scene.task}</p>
    ${scene===investigations.nile ? '<ul class="wa-sr-only" aria-label="Высоты на карте"><li>Озеро Виктория · 1 134 м</li><li>Средиземное море · 0 м</li></ul>' : ''}
    <details><summary>Показать ответ ${icon('down',17)}</summary><p>${scene.answer}</p></details>`;
}

function showTask(atlas,scene) {
  atlas.scene=scene;
  const space=atlas.querySelector('.wa-guide-task');
  space.innerHTML=taskCard(scene);
  space.hidden=!scene;
}

export function setupGuide(atlas) {
  const view = atlas.dataset.guideView;
  const region = investigations[view] ? view : '';
  atlas.region = region;
  atlas.scene = investigations[region];
  atlas.guide = true;
  atlas.maxZoom = 70;
  atlas.compare = Boolean(atlas.scene?.compare);
  if (atlas.scene) {
    const [lon,lat,span] = atlas.scene.camera;
    Object.assign(atlas.state,{lon,lat,zoom:360/span,regionalAspect:Math.cos(lat*Math.PI/180)});
    atlas.theme = atlas.scene.theme || '';
    atlas.enabled = new Set(atlas.scene.layers);
  }
  const country = countriesPanel(atlas);
  if (country) country.hidden = !atlas.hasAttribute('country');
  const toolbar = atlas.querySelector('.wa-toolbar');
  const map = atlas.querySelector('.wa-frame');
  const layerButtons = atlas.querySelector('.wa-layers');
  const baseButtons = toolbar.querySelectorAll('[data-base]');
  baseButtons[0].textContent='Рельеф';
  baseButtons[1].textContent='Страны';
  layerButtons.insertAdjacentHTML('beforebegin','<h3 class="wa-layers-title">Слои карты</h3>');
  const layers = ['water','peaks','cities','voyages'];
  const labels = ['Реки и озёра','Вершины','Столицы','Экспедиции'];
  layerButtons.querySelectorAll('[data-layer]').forEach((button,i) => {
    button.innerHTML=`${icon(layers[i],21)}${labels[i]}<i aria-hidden="true"></i>`;
  });
  layerButtons.querySelector('[data-action="clear"]').innerHTML=icon('clear',17)+'Сбросить слои';
  atlas.querySelector('.wa-home').innerHTML=icon('world',21);

  toolbar.insertAdjacentHTML('beforeend','<button type="button" class="wa-compare-button" data-action="compare" aria-pressed="false"></button>');
  map.insertAdjacentHTML('beforebegin','<div class="wa-map-pair"></div>');
  const pair = atlas.querySelector('.wa-map-pair');
  pair.append(map);
  pair.insertAdjacentHTML('beforeend',`<div class="wa-frame wa-second" hidden>
    <canvas class="wa-canvas wa-compare-canvas" tabindex="0" aria-label="Вторая карта. Управление масштабом и перемещением общее."></canvas>
    <b class="wa-compare-label"></b><div class="wa-scale" aria-hidden="true"><span></span><i></i></div>
  </div>`);
  map.insertAdjacentHTML('beforeend','<b class="wa-compare-label" hidden>Рельеф</b>');
  const caption = atlas.querySelector('.wa-caption');
  const coords = atlas.querySelector('.wa-coords');
  coords.insertAdjacentHTML('beforebegin',`<span class="wa-center" aria-hidden="true">${icon('center',17)}</span>`);
  const scale = atlas.querySelector('.wa-scale');
  scale.removeAttribute('aria-hidden');
  scale.append(atlas.querySelector('.wa-center'),coords);
  caption.insertAdjacentHTML('afterbegin','<div class="wa-general-legend"></div>');
  caption.insertAdjacentHTML('beforeend',`<div class="wa-shared-camera" hidden>
    <span>${region === 'andes' ? 'А и Б · 12° ю. ш.' : ''}</span><div>Общий масштаб
      <button type="button" data-action="out" aria-label="Отдалить обе карты">−</button><button type="button" data-action="in" aria-label="Приблизить обе карты">+</button>
    </div>
  </div>`);

  atlas.insertAdjacentHTML('beforeend',`<aside class="wa-guide-side">
    <div class="wa-search">
      <label class="wa-search-field"><input type="search" name="atlas-place" aria-label="Страна или столица" placeholder="Страна или столица"${region === 'tokyo' ? ' value="Токио"' : ''}>${icon('search',20)}</label>
      <div class="wa-search-results" hidden></div>
    </div>
    <div class="wa-place-panel"></div>
    <section class="wa-guide-task"${atlas.scene ? '' : ' hidden'}>${taskCard(atlas.scene)}</section>
    <section class="wa-guide-climate" hidden></section>
  </aside>`);
  const side = atlas.querySelector('.wa-guide-side');
  const itinerary = atlas.querySelector('.wa-itinerary');
  side.append(atlas.querySelector('.wa-layers-title'),layerButtons,itinerary);
  const sources = atlas.querySelector('.wa-source-body');
  sources.insertAdjacentHTML('beforeend','<p>Детальный рельеф и шкала высот — Mapzen Terrain Tiles. <a href="editorial/globe/regions/sources.txt" target="_blank" rel="noopener">Источники региональных карт</a>.</p>');
  // The original list and study cards are retained below the interactive map.
  atlas.insertAdjacentHTML('beforeend',`<nav class="wa-investigations" aria-label="Места для исследования">${links}<button type="button" data-action="toggle-layers">Слои карты</button><button type="button" data-action="country-list">Все страны</button></nav>`);
  const second = atlas.querySelector('.wa-compare-canvas');
  atlas.other = { ctx:second.getContext('2d'), canvas:second };
  atlas.guideLayers = layerButtons;

  const search = atlas.querySelector('[name="atlas-place"]');
  search.addEventListener('input',()=>paintSearch(atlas,search));
  search.addEventListener('keydown',event => {
    const list = atlas.querySelector('.wa-search-results');
    if (event.key === 'Escape') list.hidden=true;
    if (event.key === 'ArrowDown' && !list.hidden) {
      const button=list.querySelector('button');
      if (button) { event.preventDefault(); button.focus(); }
    }
    if (event.key === 'Enter' && !list.hidden) {
      const first=list.querySelector('button');
      if (first) { event.preventDefault(); first.click(); }
    }
  });
  atlas.querySelector('.wa-search').addEventListener('focusout',event => {
    if (!event.currentTarget.contains(event.relatedTarget)) atlas.querySelector('.wa-search-results').hidden=true;
  });
  atlas.syncGuidePlace = id => {
    atlas.region='';
    atlas.state.regionalAspect=undefined;
    atlas.pendingLocate='';
    showTask(atlas,undefined);
    atlas.querySelector('.wa-search-results').hidden=true;
    const info=atlas.countryInfo.get(id);
    search.value=info?.name || '';
    atlas.querySelector('.wa-place-panel').replaceChildren();
    if(info) paintPlace(atlas,id,'country');
    atlas.updateToolbar();
  };
  atlas.addEventListener('country',event => {
    if (country) country.hidden=false;
    if (atlas.placeId!==event.detail || atlas.placeType!=='capital')
      atlas.syncGuidePlace(event.detail);
  });
  if (region === 'tokyo') paintPlace(atlas,'jpn','capital');
  updateGuideToolbar(atlas);
}

function paintSearch(atlas,input) {
  const results = atlas.querySelector('.wa-search-results');
  const term=normalize(input.value);
  if (!term) {
    results.hidden=true;
    atlas.querySelector('.wa-place-panel').replaceChildren();
    return;
  }
  const matches=[];
  for(const [id,{name,capital}] of atlas.countryInfo) {
    const titles=[['country',name,capital],['capital',capital,name]];
    for (const [type,title,subtitle] of titles) {
      if(!title || !normalize(title).includes(term)) continue;
      matches.push({id,type,title,subtitle,rank: normalize(title) === term ? 0 : normalize(title).startsWith(term) ? 1 : 2});
    }
  }
  const html=matches.sort((a,b)=>a.rank-b.rank || a.title.localeCompare(b.title,'ru')).slice(0,9)
    .map(({id,type,title,subtitle}) => `<button type="button" data-action="search" data-place-id="${id}" data-place-type="${type}"><b>${h(title)}</b><small>${h(subtitle)}</small></button>`).join('');
  results.innerHTML=html || '<p role="status">Проверь название страны или столицы.</p>';
  results.hidden=false;
}

export function guideControl(atlas, button) {
  const { action, placeId, placeType }=button.dataset;
  if (action === 'compare') {
    atlas.compare=!atlas.compare;
    updateGuideToolbar(atlas);
    atlas.measure();
    return true;
  }
  if (action === 'toggle-layers') {
    atlas.forceLayers=!atlas.forceLayers;
    button.setAttribute('aria-pressed',String(atlas.forceLayers));
    updateGuideToolbar(atlas);
    if (atlas.forceLayers) atlas.guideLayers.scrollIntoView({block:'nearest'});
    return true;
  }
  if (action === 'country-list') { showCountries(atlas); return true; }
  if (action === 'place-profile') {
    atlas.setAttribute('country',placeId);
    atlas.dispatchEvent(new CustomEvent('country',{detail:placeId,bubbles:true,composed:true}));
    showCountries(atlas);
    return true;
  }
  if (action !== 'search') return false;
  const info=atlas.countryInfo.get(placeId);
  if (!info) return true;
  const input=atlas.querySelector('[name="atlas-place"]');
  input.value=placeType === 'capital' ? info.capital : info.name;
  atlas.querySelector('.wa-search-results').hidden=true;
  if (placeType === 'capital' && Number.isFinite(info.lon) && Number.isFinite(info.lat)) {
    atlas.setAttribute('country',placeId);
    atlas.pendingLocate='';
    atlas.enabled.add('cities');
    if (placeId === 'jpn') {
      atlas.region='tokyo';
      atlas.dataset.regionDisplay='tokyo';
      atlas.mode='physical';
      atlas.theme='';
      atlas.compare=false;
      atlas.enabled=new Set(investigations.tokyo.layers);
      showTask(atlas,investigations.tokyo);
      const [lon,lat,span]=investigations.tokyo.camera;
      atlas.state.regionalAspect=Math.cos(lat*Math.PI/180);
      atlas.setCamera(lon,lat,360/span);
      history.replaceState(history.state,'','#/atlas/globe/tokyo');
    } else {
      atlas.region='';
      showTask(atlas,undefined);
      atlas.state.regionalAspect=undefined;
      atlas.setCamera(info.lon,info.lat,9);
    }
  } else {
    atlas.region='';
    showTask(atlas,undefined);
    atlas.state.regionalAspect=undefined;
    atlas.locate(placeId);
  }
  paintPlace(atlas,placeId,placeType);
  atlas.dispatchEvent(new CustomEvent('country',{detail:placeId,bubbles:true,composed:true}));
  atlas.updateToolbar();
  input.focus({preventScroll:true});
  atlas.queue();
  return true;
}

function paintPlace(atlas,id,type) {
  const parent=atlas.querySelector('.wa-place-panel');
  const country=atlas.countryInfo.get(id);
  const tokyo=id==='jpn' && type==='capital';
  if (!country && !tokyo) return;
  const exact = n => Math.abs(n).toLocaleString('ru-RU',{maximumFractionDigits:1});
  const coordinate = (n, positive, negative) => `${exact(n)}° ${n>=0 ? positive : negative}`;
  const name=tokyo?'Токио':type==='capital'?country.capital:country.name;
  atlas.placeId=id;
  atlas.placeType=type;
  const flag=country ? flagPath(country) : 'assets/assets/traveler_mail/flags/jp.png';
  parent.innerHTML=`<section class="wa-place-card">
    <div class="wa-place-head"><img src="${h(flag)}" alt=""><div><h2>${h(name)}</h2>${tokyo ? 'Столица Японии' : type==='capital' ? `Столица · ${h(country.name)}` : `Столица · ${h(country.capital)}`}</div></div>
    ${tokyo ? '<p>Остров Хонсю · Токийский залив</p>' : ''}
    ${type === 'capital' && (tokyo || Number.isFinite(country?.lat)) ? `<dl>
      <div><dt>Широта</dt><dd>${coordinate(tokyo?35.69:country.lat,'с. ш.','ю. ш.')}</dd></div><div><dt>Долгота</dt><dd>${coordinate(tokyo?139.69:country.lon,'в. д.','з. д.')}</dd></div>
    </dl>` : ''}
    ${tokyo ? '<canvas class="wa-tokyo-inset" width="576" height="308" role="img" aria-label="Токио на северо-западном берегу Токийского залива"></canvas>' : ''}
    <button type="button" data-action="place-profile" data-place-id="${id}">${tokyo?'Справка о Японии':'Сведения о стране'} ${icon('right',16)}</button>
  </section>`;
  paintTokyoBay(atlas.querySelector('.wa-tokyo-inset'),atlas.geo);
}

export function refreshGuideData(atlas) {
  if (!atlas.guide) return;
  if (atlas.region === 'tokyo') paintPlace(atlas,'jpn','capital');
  else if (atlas.selected && atlas.selected!==atlas.placeId && atlas.countryInfo.has(atlas.selected))
    atlas.syncGuidePlace(atlas.selected);
}

export function updateGuideToolbar(atlas) {
  if (!atlas.guide) return;
  const compare=atlas.compare;
  atlas.dataset.comparing=String(compare);
  atlas.dataset.regionDisplay=atlas.region;
  atlas.querySelector('.wa-second').hidden=!compare;
  atlas.querySelector('.wa-frame > .wa-compare-label').hidden=!compare;
  atlas.querySelector('.wa-shared-camera').hidden=!compare;
  const button=atlas.querySelector('.wa-compare-button');
  button.setAttribute('aria-pressed',String(compare));
  button.innerHTML=compare ? icon('close')+'Завершить сравнение' : icon('compare')+(atlas.theme || atlas.mode==='political' ? 'Сравнить с рельефом' : 'Сравнить карты');
  atlas.querySelector('.wa-second .wa-compare-label').textContent=atlas.theme==='biomes' ? 'Биомы' : atlas.theme==='climate' || atlas.mode==='physical' ? 'Климат' : 'Страны';
  for (const layer of atlas.guideLayers.querySelectorAll('[data-layer]')) {
    const enabled=atlas.enabled.has(layer.dataset.layer);
    layer.setAttribute('aria-checked',String(enabled));
  }
  const climate=atlas.theme==='climate' || compare && atlas.mode==='physical' && !atlas.theme;
  const local=atlas.region==='andes' && compare;
  const aside=atlas.querySelector('.wa-guide-climate');
  aside.hidden = !climate && atlas.theme!=='biomes';
  const group=legend[climate ? 'climate' : 'biomes'];
  aside.innerHTML=`<h3>${climate ? local ? 'Климат на этом участке' : 'Типы климата' : 'Наземные биомы'}</h3>
    ${group.map(([color,name],i) => local && i===3 ? '' : `<div><i ${climate ? 'data-climate="'+i+'"' : 'style="background:'+color+'"'} aria-hidden="true"></i>${name}</div>`).join('')}
    ${climate ? local
      ? '<p><b>Полярный климат в тропиках?</b>С высотой становится холоднее. Крестики отмечают места, где даже в самый тёплый месяц средняя температура ниже +10 °C.</p><small>Кёппен — Гейгер · 1991–2020 гг.</small>'
      : '<small>В классификации Кёппена — Гейгера важны температура и осадки. На одной широте климат бывает разным. Данные за 1991–2020 годы.</small>' : ''}`;
  const optionalLayers=atlas.forceLayers || aside.hidden || atlas.enabled.size>0;
  atlas.guideLayers.hidden=!optionalLayers;
  atlas.querySelector('.wa-layers-title').hidden=!optionalLayers;
  atlas.querySelector('.wa-general-legend').innerHTML=climate && !compare
    ? '<div class="wa-climate-guide-key"><span>Экватор и тропики</span><span>Границы стран</span></div>'
    : atlas.detailRelief && (atlas.mode==='physical' || compare) ? heightLegend : '';
  atlas.querySelector('.wa-legend').hidden=compare || climate && !atlas.enabled.size;
  if (atlas.region === 'tokyo' && atlas.querySelector('.wa-place-card') && !atlas.forceLayers) {
    atlas.guideLayers.hidden=true;
    atlas.querySelector('.wa-layers-title').hidden=true;
  }
}

export function updateSecondary(atlas) {
  if (!atlas.guide || !atlas.compare) return;
  const scale=atlas.querySelector('.wa-second .wa-scale');
  const first=atlas.querySelector('.wa-scale');
  scale.hidden=first.hidden;
  scale.firstElementChild.textContent=first.firstElementChild.textContent;
  scale.children[1].style.width=first.children[1].style.width;
  for (const button of atlas.querySelectorAll('.wa-shared-camera button')) {
    button.disabled=button.dataset.action==='in' ? atlas.zoomIn.disabled : atlas.zoomOut.disabled;
  }
}
