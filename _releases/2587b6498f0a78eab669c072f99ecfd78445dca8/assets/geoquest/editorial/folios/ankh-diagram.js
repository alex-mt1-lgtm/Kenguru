// Keyed to the 1212 x 808 print of the city. The three numbers after
// each name are the bridge axis and deck bearing, the next two locate the key.
export const bridges = [
 ['Деревянный мост',606.5,183.5,65,704,155],
 ['Водный мост',590,224.5,19,467,210],
 ['Мост Возможностей',591.5,253.9,-2,704,248],
 ['Плаксивый мост',552,333,22,467,301],
 ['Новый мост',600,351,74,467,395],
 ['Медный мост',680,334,-42,744,316],
 ['Бриджевый мост',693,390,2,744,399],
 ['Мост Понс',615,435,84,704,474],
 ['Мост Презрения',581,481,7,467,482],
 ['Анкский мост',588,569,-15,704,566]
]
export const engraving = 'editorial/folios/ankh-city.jpg'
export const overview = 'editorial/folios/ankh-overview.webp'
const image=`<image width="1212" height="808" href="${overview}"/>`
const primary='M605 70 C570 115 598 128 621 139 C650 155 644 179 618 181 L605 183 Q592 187 592 201 L590 225 Q588 251 603 267 C624 292 604 298 587 299 Q562 301 552 333 Q543 350 574 357 Q610 352 635 339 Q666 326 680 334 Q696 349 693 390 C693 424 656 437 615 435 L586 436 Q563 447 581 469 Q590 486 572 504 Q552 539 587 567 Q603 616 582 684'
const branch='M570 355 L573 401 576 446'
function river(course,width){
 return [['#594f35',0],['#f8ebc9',1.4],['#587465',3.6],['#95b9ac',4.7],['#b8d1be',7.5],['#94b6a8',8.4],['#c5d4b5',10.3],['#9ab9aa',11.1]].map(([color,w])=>`<path d="${course}" stroke-linejoin="round" fill="none" stroke="${color}" stroke-width="${width-w}"/>`).join('')
}
function deck(x,y,a,active){
 const ink=active?'#063831':'#58452f'
 return `<g transform="translate(${x} ${y}) rotate(${a})">
 <path d="M-15 -4.5H15V4.5H-15Z" fill="${active?'#07564b':'#f8e3b2'}" stroke="#fff9e7" stroke-width="4"/>
 <path d="M-15 -4.5H15V4.5H-15Z" fill="none" stroke="${ink}" stroke-width="1.4"/>
 <path d="M-13 -6V6M13 -6V6M-11 -6V6M11 -6V6" stroke="${ink}" stroke-width="1.25"/>
 <path d="M-8 -4V4M-4 -4V4M0 -4V4M4 -4V4M8 -4V4" stroke="${active?'#cef3cc':'#825d39'}" stroke-width=".72"/>
 </g>`
}
function marker([title,x,y,a,lx,ly],i,active){
 const sign=lx<x?-1:1
 const angle=a*Math.PI/180
 const end=(i===0||i===4)?-sign:sign
 const ex=x+end*15*Math.cos(angle),ey=y+end*15*Math.sin(angle)
 const via=i===0?"H622":i===4?"H551":`H${(lx+ex)/2}`
 const path=`M${lx} ${ly} ${via} L${ex} ${ey}`
 const ink=active?'#0c5448':'#5f472b'
 const width=[177,148,195,171,133,143,170,125,172,145][i]
 return `<g class="folio-bridge-key" tabindex="0" role="button" aria-pressed="${active}" aria-label="${title}, номер ${i+11}" data-folio-bridge="${i}">
 <path d="${path}" stroke="#fff8e4" stroke-width="4.5" fill="none" stroke-linejoin="round"/>
 <path d="${path}" stroke="${ink}" stroke-width="${active?2.8:1.1}" fill="none" stroke-linejoin="round"/>
 <circle cx="${ex}" cy="${ey}" r="2.1" fill="${ink}" stroke="#fdf9ea" stroke-width=".8"/>
 ${deck(x,y,a,active)}
 <g transform="translate(${lx} ${ly})" font-family="Spectral" font-weight="600" >
  <rect x="${sign<0?-width+17:-17}" y="-17" width="${width}" height="34" rx="17" fill="${active?ink:'#fff9eb'}" opacity="${active?1:.83}"/>
  <circle r="12.5" fill="${active?'#fff8df':'#faf4df'}" stroke="${ink}" stroke-width="1.25"/>
  <text y="4.8" font-size="13.6" font-family="Roboto" font-weight="700" text-anchor="middle" fill="${ink}">${i+11}</text>
  <text class="keyPlace" x="${21*sign}" y="5.7" font-size="16.3" fill="${active?'#fffaea':'#31291f'}" text-anchor="${sign<0?'end':'start'}">${title}</text>
 </g>
 </g>`
}
export function bridgeDiagram(selection) {
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="260 111 671 538" role="group" aria-label="Схема десяти мостов через реку Анк">
 <defs>
  <filter id="dissolve7" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4.5"/></filter>
  <mask id="facet7"><rect x="312" y="514" width="155" height="94" rx="17" fill="white" filter="url(#dissolve7)"/></mask>
  <linearGradient id="edges7"><stop stop-color="#000" offset="0"/><stop stop-color="#444" offset=".26"/><stop stop-color="#fff" offset=".45"/><stop stop-color="#fff" offset=".57"/><stop stop-color="#777" offset=".75"/><stop stop-color="#000" offset="1"/></linearGradient>
  <mask id="ink7"><rect x="260" y="111" width="671" height="538" fill="url(#edges7)"/>
  ${[[631,171],[593,204],[564,254],[533,315],[575,357],[698,350],[719,391],[638,437],[558,468],[604,589],[553,185],[635,232],[642,256],[716,292],[629,399],[489,523],[662,607]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="12" fill="#222" filter="url(#dissolve7)"/>`).join('')}
  </mask>
  <linearGradient id="paper7" x1="0" x2=".8" y1="0" y2="1"><stop stop-color="#f3e6ca"/><stop offset=".56" stop-color="#fdf8ea"/><stop offset="1" stop-color="#f5edd9"/></linearGradient>
 </defs>
 <rect x="260" y="111" width="671" height="538" fill="url(#paper7)"/>
 <g mask="url(#ink7)" opacity=".28">${image}</g>
 <g fill="none" stroke="#957754" opacity=".88">
  <rect x="269" y="120" width="653" height="520"/><rect x="272" y="123" width="647" height="514" stroke-width=".5"/>
 </g>
 ${river(branch,11.6)}${river(primary,22)}
 <g font-family="Spectral" fill="#50351f" text-anchor="middle">
 <text x="390" y="161" font-size="27" font-weight="600">Мосты Анка</text>
 <path d="M307 174H381M399 174H473M385 174l5 -3 5 3 -5 3Z" fill="#936843" stroke="#936843" stroke-width=".8"/>
 <g mask="url(#facet7)" style="mix-blend-mode:multiply"><svg x="307" y="510" width="164" height="103" viewBox="35 590 209 140" preserveAspectRatio="xMidYMid slice">${image}</svg></g>
 <text x="389" y="623" font-style="italic" font-size="14.6">Набережная Анка</text>
 </g>
 ${bridges.map((span, i) => marker(span, i, i === selection)).join("")}
 </svg>`
}
