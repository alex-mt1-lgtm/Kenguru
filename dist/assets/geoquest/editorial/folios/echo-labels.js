// Local coordinates match the V12 crop. The original illustration and the
// historical scheme remain available as separate, unmodified images.
const ratio = 3840 / 1690;
export const echoImage = 'assets/assets/book_worlds/echo_city_deep_4k_redraw_v1_web.webp';
export const echoOriginal = 'assets/assets/book_worlds/echo_city_web.webp';
export const echoCrop = [173 * ratio, 325 * ratio, 1010 * ratio, 673 * ratio];
const originalPoint = ([x, y]) => [(x + 150) * ratio, (y + 256) * ratio];

export const echoPlaces = [
  ['Гребень Ехо', [588, 365], [421, 395]],
  ['Дом Макса', [756, 92], [596, 155]],
  ['Дом Мелифаро', [141, 361], [124, 360]],
  ['Холоми', [622, 637], [414, 599]],
  ['Площадь Побед Гурига VII', [872, 368], [571, 451]],
  ['Порт', [987, 715], [639, 564]],
  ['Рулх', [593, 141], [413, 310]],
  ['Хурон', [602, 276], [418, 475]],
].map(([name, point, scheme]) => ({ name, point: originalPoint(point), scheme }));

const marks = [
  [396,157,120,'Джуффинова','дюжина'], [440,231,62,'Дом','Мохи'], [593,141,88,'Рулх'],
  [915,108,85,'Жирный','индюк'], [990,209,88,'Обжора','Бунба'], [785,277,91,'Дом','у Моста'],
  [872,368,149,'Площадь Побед','Гурига VII'], [433,435,68,'Дом','Кофы'], [777,456,105,'Дом','Меламори'],
  [947,490,111,'Мохнатый','дом'], [942,605,93,'Квартал','Свиданий'], [622,637,85,'Холоми'],
  [81,324,109,'Дом','Мелифаро'], [241,628,130,'Дом','Джуффина'], [987,715,67,'Порт'],
];
const roofs = [
  [412,224,371,227], [749,291,719,289], [406,427,354,403], [760,476,761,492],
  [129,330,141,361], [267,608,282,556], [900,503,858,549],
];

const caption = ([x, y, width, first, second]) => {
  const height = second ? 48 : 31;
  return `<g transform="translate(${x} ${y})">
    <rect x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="16" fill="#e6d8af" filter="url(#echo-ink-mask)"/>
    <text y="${second ? -3 : 6}" paint-order="stroke" stroke="#e6d8af" stroke-width="4" stroke-linejoin="round">${first}${second ? `<tspan x="0" y="15">${second}</tspan>` : ''}</text>
  </g>`;
};
const leader = ([x, y, a, b]) => `<g fill="none" stroke-linecap="round">
  <path d="M${x} ${y}L${a} ${b}" stroke="#fdf3d4" stroke-width="4.6"/>
  <path d="M${x} ${y}L${a} ${b}" stroke="#403421" stroke-width="1.7"/>
  <circle cx="${a}" cy="${b}" r="4.1" stroke="#fff3d4" stroke-width="2.2" fill="#48341d"/>
</g>`;

export function echoLabels(active) {
  // This removable overlay corrects the illustration’s typesetting against the
  // earlier scheme. Ties point to representative roofs.
  return `<g class="folio-echo-labels" transform="scale(${ratio}) translate(150 256)" fill="#232b23" font-family="Spectral, Georgia, serif" font-size="16" text-anchor="middle" font-weight="600">
  <defs>
    <filter id="echo-ink-mask" x="-28%" y="-45%" width="156%" height="190%"><feGaussianBlur stdDeviation="3.5"/></filter>
    <linearGradient id="echo-bridge-ink" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#7e563e"/><stop offset=".5" stop-color="#ae8b60"/><stop offset="1" stop-color="#604938"/></linearGradient>
    <pattern id="echo-bridge-balusters" width="9" height="12" patternUnits="userSpaceOnUse"><path d="M2 0v12M5 0v12" stroke="#e0b884" stroke-width="1.3"/><path d="M3 0v12" stroke="#47352a" stroke-width="1"/></pattern>
  </defs>
  <g transform="translate(587 365) rotate(7)">
    <path d="M-57 -17H57V14H-57z" fill="url(#echo-bridge-ink)" stroke="#745841" stroke-width="2"/>
    <path d="M-58 -14H58M-58 -8H58M-58 7H58M-58 12H58" stroke="#c7a277" stroke-width="2"/>
    <path d="M-57 -7H57V6H-57z" fill="url(#echo-bridge-balusters)"/>
  </g>
  ${roofs.map(leader).join('')}
  ${marks.map(caption).join('')}
  ${active === 0 ? '<ellipse cx="587" cy="365" rx="126" ry="36" transform="rotate(7 587 365)" fill="none" stroke="#fff8e1" stroke-width="7"/><ellipse cx="587" cy="365" rx="126" ry="36" transform="rotate(7 587 365)" fill="none" stroke="#15594c" stroke-width="3"/>' : ''}
  <path d="M649 423L635 403" stroke="#fff8e1" stroke-width="4" stroke-linecap="round"/>
  <path d="M649 423L635 403" stroke="#155046" stroke-width="2" stroke-linecap="round"/>
  <rect x="597" y="423" width="118" height="27" fill="#155046" rx="4" stroke="#f5e6bf"/>
  <text x="656" y="442" font-size="17" fill="#fff9dd">Гребень Ехо</text>
</g>`;
}
