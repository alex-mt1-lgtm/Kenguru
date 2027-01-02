// The maps are distinct plates with different projections and spelling.
// rx,ry refer to the local illustration, bx,by to the unmodified English plate.
export const narniaPlaces = [
 // ru, en, illustrated point, book point, print offset, orientation, label type
 ['Кэр-Паравел','Cair Paravel',774,504,493,593,0,62,0,'town'],
 ['Великая река','Great River',512,503,240,568,-20,-30,-4,'water'],
 ['Галма','Galma',885,481,559,620,6,-27,-3,'water'],
 ['Болотные земли','Marsh',718,390,540,497,0,-38,-10,'low'],
 ['Нарния','Narnia',465,390,301,538,0,0,0,'realm'],
 ['Анвард','Anvard',691,669,494,841,0,-34,0,'town'],
 ['Орландия','Archenland',440,714,261,832,0,0,-2,'realm'],
 ['Тархистанский залив','Bight of Calormen',1110,580,760,648,0,0,3,'water'],
 ['Семь островов','The Seven Isles',1137,297,754,386,-17,76,0,'water'],
 ['Восточное море','Great Eastern Ocean',1150,147,957,322,0,0,0,'water'],
 ['Фонарная пустошь','Lantern Waste',145,369,162,398,16,-4,-11,'low'],
 ['Дикие земли Севера','Wild Lands of the North',447,159,454,308,0,0,-2,'low'],
 ['Эттинсмур','Ettinsmoor',468,265,450,401,0,0,-7,'low'],
 ['Харфанг','Harfang',562,56,446,56,0,44,0,'town'],
 ['Великая пустыня','Great Desert',530,832,324,971,0,0,-5,'low'],
 ['Ташбаан','Tashbaan',718,940,510,1072,0,-44,0,'town'],
 ['Тархистан','Calormen',368,926,238,1149,0,0,-5,'realm'],
 ['Одинокие острова','The Lone Islands',1347,743,959,941,0,76,-5,'water']
]
const clamp=(x,max)=>Math.max(0,Math.min(x,max))
const circle=(x,y,rx,ry)=>`<g fill="none" transform="translate(${x} ${y})">
 <ellipse rx="${rx}" ry="${ry}" stroke="#fffceb" stroke-width="6" vector-effect="non-scaling-stroke"/>
 <ellipse rx="${rx}" ry="${ry}" stroke="#0f5149" stroke-width="2.6" vector-effect="non-scaling-stroke"/></g>`
// An optional, typeset English key follows the place names on the archival plate.
const originals=[
 ['Great River',304,581,23,102,'#fff8dc'],
 ['Beruna',384,602,-40,68,'#fbf4d6'],
 ['Cair Paravel',570,655,-3,132,'#c8e1a5'],
 ['Galma',605,617,-6,57,'#bddda2'],
 ['Marsh',572,465,2,74,'#ffed9b'],
 ['Glasswater',491,696,-12,95,'#b9d99a'],
 ["Aslan’s How",278,641,-25,98,'#fff4cd'],
 ['Dancing Lawn',228,693,-8,103,'#f9edcb']
]
function english(x,y,w,h){
 return `<defs>
  <filter id="folio-print-sharpness" color-interpolation-filters="sRGB">
   <feConvolveMatrix order="3" kernelMatrix="0 -0.43 0 -0.43 2.72 -0.43 0 -0.43 0" preserveAlpha="true"/>
   <feColorMatrix type="saturate" values="0.82"/>
   <feComponentTransfer>
   <feFuncR type="linear" slope="1.11" intercept="-.071"/><feFuncG type="linear" slope="1.11" intercept="-.071"/><feFuncB type="linear" slope="1.11" intercept="-.071"/>
   </feComponentTransfer>
  </filter>
  <filter id="folio-print-ink-edge" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="2.3"/></filter>
 </defs><g text-anchor="middle" font-style="italic" font-family="Spectral" font-size="17.3" font-weight="600">${originals.map(([title,xx,yy,r,width,bg])=>{
 if(xx-width/2<x||xx+width/2>x+w||yy-12<y||yy+12>y+h)return ''
 const detail=["Aslan’s How","Dancing Lawn","Glasswater","Beruna"].includes(title)
 return `<g font-size="${detail?15:17.8}" font-weight="${detail?500:600}" transform="translate(${xx} ${yy})rotate(${r})">
 <rect x="${-width/2}" y="-10.7" width="${width}" height="21.4" rx="8" fill="${bg}" filter="url(#folio-print-ink-edge)"/>
 <text y="5" fill="${title==='Great River'?'#154252':'#2f301c'}" paint-order="stroke" stroke-linejoin="round" stroke="${bg}" stroke-width="2.75">${title}</text></g>`
 }).join('')}</g>`
}


export function narniaCompareMap(j, original, scale, print = true) {
 const d=narniaPlaces[j],cx=d[original?4:2],cy=d[original?5:3]
 const width=original?1080:1536,height=original?1600:1024
 const w=(original?557:855)*scale, h=w*426/647
 const ox=clamp(cx-w*(j===0?(original?.719:.719):.5),width-w),oy=clamp(cy-h*(j===0?.391:.5),height-h)
 const file=original?'assets/assets/book_worlds/narnia.webp':'editorial/folios/narnia.webp'
 const scene=`<image style="${original&&print?'filter:url(#folio-print-sharpness)':''}" width="${width}" height="${height}" href="${file}"/>`
 const isArea=[4,6,7,9,11,12,14,16].includes(j)
 const district=({4:[189,48],6:[190,45],7:[141,60],9:[100,95],11:[242,56],12:[110,65],14:[128,60],16:[150,120]})[j]
 const ring=isArea?(original?circle(cx,cy,...district):circle(cx,cy,Math.max(116,d[0].length*10)*scale,37*scale)):original?circle(cx,cy,j===0?29:17,j===0?48:17):circle(cx,cy,j===0?39:24,j===0?32:24)
 const labels=narniaPlaces.map(([ru,en,rx,ry,bx,by,dx,dy,a,kind],i)=>{
  const here=i===j, water=kind==='water', realm=kind==='realm', town=kind==='town'
  const s=here?31:realm?32:town?26:24
  const size=s*scale
  const x=rx+dx,y=ry+dy
  const title=realm?ru.toLocaleUpperCase('ru'):ru
  const extent=title.length*size*.32
  if(!here&&(x-extent<ox||x+extent>ox+w||y-size<oy||y+size>oy+h))return ''
  const color=here?'#093d34':water?'#103f57':realm?'#24352c':'#3f2e1c'
  const bg=water?'#e6eff1':'#fff6dd'
  return `<text class="folio-compare-name" transform="translate(${x} ${y}) rotate(${a})" y="${.28*size}" letter-spacing="${realm?4:0}" font-style="${water||kind==='low'?'italic':'normal'}" stroke="${bg}" fill="${color}" font-weight="${here?700:600}" font-size="${size}">${title}</text>`
 }).join('')
 return `<svg role="img" aria-label="${original?d[1]:d[0]}" xmlns="http://www.w3.org/2000/svg" viewBox="${ox} ${oy} ${w} ${h}">
 ${scene}${original&&print?english(ox,oy,w,h):''}${ring}${original?'':`<g text-anchor="middle" paint-order="stroke" stroke-width="5" stroke-linejoin="round" font-family="Spectral">${labels}</g>`}
 </svg>`
}
