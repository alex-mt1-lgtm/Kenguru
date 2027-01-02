export const investigations = {
  nile: {
    camera: [32, 15.75, 83.7], layers: ['water'], contrast: 460,
    name: 'От озера к морю', task: 'Проследи путь воды от озера Виктория до моря. Какова разница высот в метрах?',
    answer: '1 134 м. Озеро Виктория находится на высоте 1 134 м, а Средиземное море — на уровне моря.',
  },
  danube: {
    camera: [17.75, 47.745, 7.3], layers: ['water','cities'], contrast: 170,
    name: 'Три столицы', task: 'Теплоход идёт по Дунаю из Вены в Будапешт. Какая ещё столица встретится по пути?',
    answer: 'Братислава, столица Словакии. Она лежит между Веной и Будапештом.',
  },
  africa: {
    camera: [16, 2, 166], layers: [], theme: 'climate',
    name: 'Климат Африки', task: 'Сверь узоры в кругах А и Б с легендой. Где климат засушливый, а где тропический?',
    answer: 'В точке А, в Сахаре, климат засушливый. В точке Б, в бассейне Конго, — тропический.',
  },
  andes: {
    camera: [-73.4, -12, 9.85], layers: [], theme: 'climate', compare: true, contrast: 500, size: [461,456],
    name: 'По обе стороны Анд', task: 'Точки А и Б на одной широте. Где суше — у океана (А) или к востоку от гор (Б)?',
    answer: 'У океана, в точке А, климат засушливый. Восточнее Анд, в точке Б, лежат влажные тропики.',
  },
  tokyo: {
    camera: [137, 37.25, 26.8], layers: ['cities'], contrast: 500,
    name: 'Проверь себя', task: 'Какой океан омывает Японию с востока?',
    answer: 'Тихий океан. К западу от Хонсю находится Японское море.',
  },
};
const bay = { camera:[139.83,35.5,1.65], size:[288,154], contrast:95 };
const url = file => new URL(file, import.meta.url).href;
const localData = new Map();
const regionalRaster = new Map();
const regionalPaths = new Map();
const heights = [
  [0,150,193,152], [200,198,215,156], [500,239,222,167], [1000,231,181,127],
  [2000,190,133,95], [4000,153,107,81], [6000,126,87,71],
];
const waterColor = [185,219,227];
const waterRange = [52,38,22];

function load(file, read) {
  if (!localData.has(file)) {
    localData.set(file,fetch(url('regions/'+file)).then(response => {
      if (!response.ok) throw Error(response.status);
      return read(response);
    }).catch(() => null));
  }
  return localData.get(file);
}

function project(camera,w,h) {
  const [lon,lat,span] = camera;
  const sx = w/span;
  const sy = sx/Math.cos(lat*Math.PI/180);
  return {
    sx, sy, x:l => w/2+(l-lon)*sx, y:p => h/2-(p-lat)*sy,
    bounds:[lon-w/(2*sx),lat-h/(2*sy),lon+w/(2*sx),lat+h/(2*sy)],
  };
}

function feature(points,close) {
  const path = new Path2D();
  points.forEach(([x,y],i) => path[i ? 'lineTo' : 'moveTo'](x,-y));
  if (close) path.closePath();
  return path;
}

function pathEntry(name) {
  if (!regionalPaths.has(name)) {
    const entry={ path:null, complete:false, waiting:new Set() };
    entry.ready=load(name+'.json',r=>r.json()).then(points => {
      if (points) {
        if (name==='stream') points=[...points[1].slice().reverse().slice(0,-1),...points[0]];
        entry.path=feature(points,name!=='stream');
      }
      return entry.path;
    }).finally(() => {
      entry.complete=true;
      for (const update of entry.waiting) update();
      entry.waiting.clear();
    });
    regionalPaths.set(name,entry);
  }
  return regionalPaths.get(name);
}

export function regionalPath(name,update) {
  const entry=pathEntry(name);
  if (!entry.complete) entry.waiting.add(update);
  return entry.path;
}

async function generateRelief(region, geo) {
  const spec = region === 'bay' ? bay : investigations[region];
  const [w,h] = spec.size || [930,464];
  const bounds = project(spec.camera,w,h);
  const data = await load(region+'.dem.gz', async response => {
    const received = await response.arrayBuffer();
    const header = new Uint8Array(received,0,Math.min(received.byteLength,2));
    // A host that sends Content-Encoding: gzip leaves the browser to unpack it.
    if (header[0] !== 31 || header[1] !== 139 || received.byteLength === w*h*2) return new Int16Array(received);
    const stream = new Blob([received]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Int16Array(await new Response(stream).arrayBuffer());
  });
  if (data?.length !== w*h) return null;
  const honshu = ['bay','tokyo'].includes(region) ? await pathEntry('honshu').ready : null;
  const raster = document.createElement('canvas');
  raster.width=w; raster.height=h;
  const ctx = raster.getContext('2d',{willReadFrequently:true});
  const [left,bottom,right,top] = bounds.bounds;
  ctx.setTransform(bounds.sx,0,0,bounds.sy,bounds.x(0),bounds.y(0));
  ctx.fillStyle = '#fff';
  for (const {id,parts} of geo.countries) {
    for (const [index,{box:[a,b,c,d],path}] of parts.entries()) {
      if (a > right || c < left || d < bottom || b > top) continue;
      ctx.fill(honshu && id === 'jpn' && index === 0 ? honshu : path,'evenodd');
    }
  }
  ctx.resetTransform();
  const buffer = ctx.getImageData(0,0,w,h);
  const pixels = buffer.data;
  for (let j=0;j<h;j++) {
    for (let i=0;i<w;i++) {
      const p=j*w+i;
      const z=data[p], land=pixels[4*p+3]>120;
      const elevation=Math.max(z,0);
      const depth=Math.min(1,Math.max(0,-z/4700));
      const dx=data[p+(i<w-1?1:0)]-data[p-(i?1:0)];
      const dy=data[p+(j<h-1?w:0)]-data[p-(j?w:0)];
      const slope=Math.hypot(dx,dy);
      const shadow=land ? (dx+dy-.22*slope)/Math.hypot(spec.contrast,slope)*30 : (dx+dy)/Math.hypot(1050,slope)*7;
      let index=1;
      while(index<heights.length-1 && heights[index][0]<elevation) index++;
      const start=heights[index-1], end=heights[index];
      const t=Math.min(1,(elevation-start[0])/(end[0]-start[0]));
      for(let k=0;k<3;k++) {
        pixels[p*4+k]=(land ? start[k+1]+(end[k+1]-start[k+1])*t : waterColor[k]-depth*waterRange[k])+shadow;
      }
      pixels[p*4+3]=255;
    }
  }
  ctx.putImageData(buffer,0,0);
  return { raster, bounds:bounds.bounds };
}

export function hasRegionalRelief(region,view) {
  const asset=regionalRaster.get(region)?.asset;
  if (!asset || view.zoom < 2) return false;
  const [left,bottom,right,top]=asset.bounds;
  return view.lon >= left && view.lon <= right && view.lat >= bottom && view.lat <= top;
}

export function drawRegionalTerrain(ctx, atlas, view, shift) {
  if (!atlas.geo || !investigations[atlas.region]?.contrast || view.zoom < 2) return;
  if (!regionalRaster.has(atlas.region)) {
    const entry = { asset:null, waiting:new Set([atlas.queue]) };
    regionalRaster.set(atlas.region,entry);
    generateRelief(atlas.region,atlas.geo).then(data => {
      entry.asset = data;
    }).catch(() => {}).finally(() => {
      for (const queue of entry.waiting) queue();
      entry.waiting.clear();
      entry.complete = true;
    });
  }
  const entry = regionalRaster.get(atlas.region);
  if (!entry.complete) entry.waiting.add(atlas.queue);
  if (!entry.asset) return;
  const { raster, bounds:[a,b,c,d] } = entry.asset;
  ctx.drawImage(raster,view.x(a+shift),view.y(d),(c-a)*view.sx,(d-b)*view.sy);
}

const climateColors = [
  [59,[39,124,112],[247,255,232]], [223,[242,194,120],[162,106,48]],
  [149,[171,200,140],[36,63,38]], [151,[137,133,181],[49,33,78]],
  [225,[243,244,250],[64,84,104]],
];
const classes = new Map(climateColors.map(([code],i) => [code,i]));
const validCodes = new Set(classes.keys());
let climateRegion;
const climateCanvas = document.createElement('canvas');
const climateContext = climateCanvas.getContext('2d',{willReadFrequently:true});
function ink(x,y,category) {
  switch (category) {
    case 0: return (x%8-4)**2 + (y%8-4)**2 < 2;
    case 1: return (x+y)%13 <= 1;
    case 2: return y%10 === 4 && x%11 >= 3 && x%11 <= 8;
    case 3: return x%9 <= 1;
    case 4: return (x%12===6 && Math.abs(y%12-6)<=2) || (y%12===6 && Math.abs(x%12-6)<=2);
    default: return false;
  }
}
export function drawClimate(ctx,image,view,shift) {
  const w = Math.round(view.width), h = Math.round(view.height);
  if (!w || !h) return;
  if (!climateRegion || climateRegion.image !== image) {
    const bitmap = document.createElement('canvas');
    bitmap.width=image.naturalWidth; bitmap.height=image.naturalHeight;
    const imageCtx=bitmap.getContext('2d',{willReadFrequently:true});
    imageCtx.drawImage(image,0,0);
    const source=imageCtx.getImageData(0,0,bitmap.width,bitmap.height).data;
    const codes = new Uint8Array(bitmap.width*bitmap.height);
    for (let i=0;i<codes.length;i++) codes[i] = validCodes.has(source[i*4]) ? source[i*4] : 0;
    climateRegion = { image, codes, width:bitmap.width, height:bitmap.height };
  }
  if (climateCanvas.width !== w || climateCanvas.height !== h) {
    climateCanvas.width=w; climateCanvas.height=h;
  }
  const buffer = climateContext.createImageData(w,h);
  const {codes,width,height} = climateRegion;
  const px0=view.x(shift-180), py0=view.y(90);
  const ix=Math.max(0,Math.ceil(px0)), ie=Math.min(w,Math.ceil(view.x(shift+180)));
  const iy=Math.max(0,Math.ceil(py0)), je=Math.min(h,Math.ceil(view.y(-90)));
  for(let y=iy;y<je;y++) {
    const row=Math.min(height-1,Math.floor((y-py0)*height/(view.sy*180)))*width;
    for(let x=ix;x<ie;x++) {
      const code=codes[row+Math.min(width-1,Math.floor((x-px0)*width/(view.sx*360)))];
      if (!code) continue;
      const group=classes.get(code);
      const [, fill, hatch] = climateColors[group];
      const color=ink(x,y,group) ? hatch : fill;
      const i=(y*w+x)*4;
      buffer.data[i]=color[0];buffer.data[i+1]=color[1];buffer.data[i+2]=color[2];buffer.data[i+3]=255;
    }
  }
  climateContext.putImageData(buffer,0,0);
  ctx.drawImage(climateCanvas,0,0,view.width,view.height);
}

const line = (ctx, points, color, width, dash = []) => {
  ctx.beginPath();
  points.forEach(([x,y],i) => ctx[i ? 'lineTo' : 'moveTo'](x,y));
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
};

// Bounds include the halo and rotation. Reserve the height callouts first,
// then fit the rivers, countries and more distant names around them.
function text(ctx,v,word,lon,lat,size=18,angle=0,sea=false) {
  let x=v.x(lon), y=v.y(lat);
  if(x<0 || x>v.width || y<0 || y>v.height) return;
  const scale=v.width<500 ? (v.width<350 ? .78 : .9) : 1;
  const px=Math.max(12,size*scale), rad=angle*Math.PI/180;
  const lines=word.split('\n');
  ctx.save();
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font=sea ? `italic 600 ${px}px Spectral, Georgia, serif` : `600 ${px}px Roboto, sans-serif`;
  if (v.names) {
    const width=Math.max(...lines.map(line=>ctx.measureText(line).width));
    const height=lines.length*px*1.08;
    const w=(Math.abs(width*Math.cos(rad))+Math.abs(height*Math.sin(rad)))/2+3;
    const h=(Math.abs(width*Math.sin(rad))+Math.abs(height*Math.cos(rad)))/2+3;
    const shifts=[[0,0],[-6,0],[6,0],[0,-8],[0,8],[-12,0],[12,0],[0,-14],[0,14],[-18,0],[18,0],[-12,-8],[-12,8],[12,8],[12,-8],[0,-19],[0,19],[-18,9],[-20,-6]];
    const free=shifts.find(([a,b])=>x+a>=w && y+b>=h && x+a+w<=v.width && y+b+h<=v.height &&
      !v.names.some(box=>Math.abs(x+a-box.x)<box.w+w && Math.abs(y+b-box.y)<box.h+h));
    if (!free) {ctx.restore();return;}
    x+=free[0];y+=free[1];
    v.names.push({x,y,w,h});
  }
  ctx.translate(x,y);
  ctx.rotate(rad);
  ctx.strokeStyle=sea?'#deeff4ef':'#fffef2eb';
  ctx.fillStyle=sea?'#155470':'#233f35';
  ctx.lineJoin='round';
  ctx.lineWidth=3.6;
  lines.forEach((line,i)=>{
    const dy=(i-(lines.length-1)/2)*px*1.1;
    ctx.strokeText(line,0,dy);
    ctx.fillText(line,0,dy);
  });
  ctx.restore();
}

export function mapMarker(ctx,v,word,lon,lat,dx,dy,type='capital') {
  const u=v.x(lon), s=v.y(lat);
  if (u<0 || u>v.width || s<0 || s>v.height) return;
  const capital=type==='capital', area=type==='area';
  const bg=capital?'#104f46':area?'#242c32':'#194f6b';
  const r=area ? (v.width<500?9.5:15) : capital?8:5.3;
  const scale=v.width<450?.78:1;
  ctx.save();
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font=`600 ${16*scale}px Roboto, sans-serif`;
  const split=v.names && v.width<500 && word.includes(" · ");
  const rows=split?word.split(" · "):[word];
  const width=area?32*scale:Math.max(...rows.map(label=>ctx.measureText(label).width))+(split?14:22)*scale;
  const height=(split?46:32)*scale;
  const a=Math.max(width/2+4,Math.min(v.width-width/2-4,u+dx*scale));
  const b=Math.max(height/2+3,Math.min(v.height-height/2-3,s+dy*scale));
  if (v.names) v.names.push({x:a,y:b,w:width/2+3,h:height/2+3},{x:u,y:s,w:r+2,h:r+2});
  const L=Math.max(1,Math.hypot(a-u,b-s));
  const start=[u+(a-u)*r/L,s+(b-s)*r/L];
  line(ctx,[start,[a,b]],'#fffef6',4.5);
  line(ctx,[start,[a,b]],bg,1.7);
  ctx.beginPath();
  if (capital) { ctx.moveTo(u,s-r); ctx.lineTo(u+r,s); ctx.lineTo(u,s+r); ctx.lineTo(u-r,s); ctx.closePath(); }
  else ctx.arc(u,s,r,0,Math.PI*2);
  ctx.lineWidth=area?5:3; ctx.strokeStyle='#fffef6'; ctx.stroke();
  if (area) { ctx.strokeStyle=bg; ctx.lineWidth=2; ctx.stroke(); }
  else { ctx.fillStyle=capital?'#8b3621':'#1c5774'; ctx.fill(); }
  ctx.beginPath();
  ctx.roundRect(a-width/2,b-height/2,width,height,area?height/2:5);
  ctx.fillStyle=bg;
  ctx.fill();
  ctx.strokeStyle='#fffef8';
  ctx.lineWidth=1.7;
  ctx.stroke();
  ctx.fillStyle='#fffef8';
  rows.forEach((label,i)=>ctx.fillText(label,a,b+1+(i-(rows.length-1)/2)*18*scale));
  ctx.restore();
}

function drawWater(ctx,v,parts,color,width,fill) {
  ctx.save();
  ctx.setTransform(1,0,0,1,0,0);
  const pixelRatio=ctx.canvas.width/v.width;
  ctx.setTransform(pixelRatio*v.sx,0,0,pixelRatio*v.sy,pixelRatio*v.x(0),pixelRatio*v.y(0));
  ctx.lineJoin=ctx.lineCap='round';
  ctx.lineWidth=width/v.sy;
  ctx.strokeStyle=color;
  for (const {path} of parts) {
    if (fill) { ctx.fillStyle=fill; ctx.fill(path,'evenodd'); }
    ctx.stroke(path);
  }
  ctx.restore();
}

export function drawInvestigation(ctx,atlas,v) {
  const { region,enabled,geo } = atlas;
  if (!investigations[region] || !geo) return;
  const water = (name,lon,lat,size,angle) => text(ctx,v,name,lon,lat,size,angle,true);
  const land = (name,lon,lat,size,angle) => text(ctx,v,name,lon,lat,size,angle);
  const mark = (...args) => mapMarker(ctx,v,...args);
  const activeRegion = Math.abs(v.lon-investigations[region].camera[0])<100 && v.zoom>1.01;
  if (!activeRegion) return;
  if (region==='nile') {
    const compact=v.width<740;
    v.names=[];
    if (enabled.has('water')) {
      const nile=geo.rivers.filter(r=>['Нил','Белый Нил','река Думьят'].includes(r.name)||r.parts[0].box[0]===30.395);
      const flow=nile.flatMap(r=>r.parts).filter(p=>p.box[1]>=0);
      drawWater(ctx,v,flow,'#fffee4ea',4.9);
      drawWater(ctx,v,flow,'#045d8b',2.95);
      const victoria=geo.lakes.find(l=>l.name==='Виктория');
      if (victoria) drawWater(ctx,v,victoria.parts,'#075985',1.4,'#4499bb');
      mark('Средиземное море · 0 м',30.395,31.458,-147,compact?-14:-18,'water');
      mark('Озеро Виктория · 1 134 м',33.187,.428,139,12,'water');
      water('Нил',compact?28.85:30.31,23.25,18,-72);
      water('Белый Нил',compact?34.7:34.1,compact?8:9.15,compact?14:17,-79);
    }
    water('Красное море',compact?39.2:39.3,compact?21.5:19.4,compact?14:16,63);
    land('Египет',compact?23.6:25.8,26.4,compact?15:17);
    land('Судан',compact?25:26.2,15.3,compact?15:17);
    land('Эфиопия',compact?41.3:40.4,8.3,compact?15:17);
    land(compact?'Саудовская\nАравия':'Саудовская Аравия',compact?49.8:46,24.7,compact?14:16);
    land('Сахара',compact?13.2:10.2,18.5,compact?19:24);
    water(compact?'Индийский\nокеан':'Индийский океан',compact?52.6:60,compact?6.3:5.1,compact?14.5:20);
  } else if (region==='danube') {
    land('Австрия',15.39,47.34,20);
    land('Словакия',19.31,48.58,20);
    land('Венгрия',20.14,47.04,20);
    if (enabled.has('water')) {
      const danubePath=regionalPath('stream',atlas.queue);
      if (danubePath) {
        drawWater(ctx,v,[{path:danubePath}],'#fffdf0',5.8);
        drawWater(ctx,v,[{path:danubePath}],'#056595',3);
      }
      const balaton=regionalPath('balaton',atlas.queue);
      if (balaton) drawWater(ctx,v,[{path:balaton}],'#4686a4',.75,'#90c6dd');
      water('Балатон',17.56,46.989,17,-27);
      water('Дунай',18.055,47.886,19,-2);
    }
    if (enabled.has('cities')) {
      mark('Вена',16.38,48.22,-65,62);
      mark('Братислава',17.11,48.15,63,-65);
      mark('Будапешт',19.04,47.5,89,21);
    }
  } else if (region==='africa') {
    const compact=v.width<620;
    if (atlas.theme==='climate') {
      for(const lat of [23.436,0,-23.436]) {
        const points=[[0,v.y(lat)],[v.width,v.y(lat)]];
        line(ctx,points,'#fffdf0e6',3,[6,4]);
        line(ctx,points,'#162f3d',1.5,[6,4]);
      }
      land('Северный тропик',compact?-35:-47,compact?29:26.3,15);
      land('Экватор',-26,compact?5.5:3.1,15);
      land('Южный тропик',67,compact?-18:-20.4,15);
      mark('А',9,17.1,compact?-40:-54,0,'area');
      mark('Б',21,-5.4,compact?40:54,0,'area');
    }
    if (compact) {
      water('Атлантический\nокеан',-25,-11,15);
      water('Индийский\nокеан',74,0,15);
    } else {
      water('Атлантический',-20,-10,18);
      water('океан',-20,-14,18);
      water('Индийский океан',67,-10,19);
    }
    land('Сахара',compact?13:9,compact?29:27.2,19);
    land('Бассейн Конго',21,compact?6.5:4.34,17);
  } else if (region==='andes') {
    land('Перу',-74.65,-9,18);
    land('Бразилия',-69.97,-8.65,16);
    if (!atlas.theme) land('Анды',-74.7,-13.54,20,36);
    water('Тихий океан',-76.6,-15.03,17,27);
    const parallel=[[v.x(-76.84)+10,v.y(-12)],[v.x(-70.75)-10,v.y(-12)]];
    line(ctx,parallel,'#fffef9',4.5);
    line(ctx,parallel,'#202b31',1.9,[4,4]);
    mark('А',-76.84,-12,-23,-41,'area');
    mark('Б',-70.75,-12,-23,-41,'area');
  } else if (region==='tokyo') {
    water('Японское море',134.45,40.9,20,-22);
    water('Тихий океан',144.15,34.14,23);
    land('Хонсю',137.63,36.49,21,-33);
    land('Сикоку',133.47,33.73,15);
    land('Кюсю',130.84,32.94,16);
    if (enabled.has('cities')) mark('Токио',139.69,35.69,111,-49);
  }
}

let bayRaster;
export function paintTokyoBay(canvas,geo) {
  if (!canvas || !geo) return;
  bayRaster ||= generateRelief('bay',geo).catch(() => null);
  bayRaster.then(asset => {
    if (!asset || !canvas.isConnected) return;
    const ctx=canvas.getContext('2d');
    const [w,h]=bay.size;
    const v={...project(bay.camera,w,h), width:w, height:h};
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    ctx.drawImage(asset.raster,0,0);
    mapMarker(ctx,v,'Токио',139.69,35.69,-65,-7);
    text(ctx,v,'Токийский',140.26,35.49,17,0,true);
    text(ctx,v,'залив',140.26,35.4,17,0,true);
    ctx.fillStyle='#fffdf5ed';
    ctx.beginPath();ctx.roundRect(8,h-31,100,24,4);ctx.fill();
    ctx.font='600 13px Roboto, sans-serif';ctx.fillStyle='#19413c';
    ctx.fillText('20 км',15,h-15);
    const bar=20*v.sy/111.195;
    line(ctx,[[59,h-22],[59,h-15],[59+bar,h-15],[59+bar,h-22]],'#19413c',1.5);
  });
}
