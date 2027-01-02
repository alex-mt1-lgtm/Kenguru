// The world overview uses the same projection, country outlines and background
// as the atlas. Flags are real links/buttons; the list stays usable without Canvas.
export function journalMap(root,ids,selected) {
  const atlas=root.querySelector("world-atlas");
  if (!atlas) return;
  atlas.mode="political";
  atlas.enabled.clear();
  atlas.canvas.tabIndex=-1;
  atlas.canvas.setAttribute("aria-hidden","true");
  const flags=[...root.querySelectorAll("[data-flag]")];
  const offsets={jpn:[42,16],isl:[-39,23],egy:[-42,-17],ken:[45,17],can:[-44,-19],ury:[44,17]};
  atlas.customLabels=(c,v)=>{
    const factor=Math.min(1,v.width/710);
    const compact=v.width<560;
    const intro = root.querySelector(".log-start");
    // Keep the short leaders anchored to their own country as the map grows.
    // Send the neighbouring African flags in opposite directions.
    const mobile = matchMedia("(max-width: 600px)").matches && compact && intro && {
      isl:[-21,16],egy:[-28,31],ken:[29,17],jpn:[5,27]
    };
    const occupied=[];
    c.save();
    c.lineJoin="round"; c.lineCap="round";
    c.textAlign="center"; c.textBaseline="middle";
    function label(txt,lon,lat,angle=0,water=false) {
      if (compact) return;
      const x=v.x(lon),y=v.y(lat);
      c.save();
      c.translate(x,y);c.rotate(angle*Math.PI/180);
      c.font=water?"italic 15px Spectral":"500 14px Roboto";
      c.lineWidth=4;c.strokeStyle=water?"#dbf3f8c4":"#fffff1de";
      c.strokeText(txt,0,0);c.fillStyle=water?"#195a72":"#274c49";c.fillText(txt,0,0);
      c.restore();
      occupied.push([x,y,c.measureText(txt).width/2+10,8]);
    }
    label("Тихий океан",-135,-9,0,true);
    label("Индийский океан",83,-29,0,true);
    label("Атлантика",-32.5,8,-47,true);
    label("Австралия",134,-25);label("Африка",19,4);label("Азия",90,50);label("Европа",33,56);
    label("Северная Америка",-112,32);label("Южная",-59,-6);label("Америка",-59,-15);
    if (!atlas.geo) {c.restore();return;}
    const regions=ids.map(id=>[id,atlas.geo.countryIndex.get(id)]).filter(([,r])=>r);
    c.save();
    c.translate(v.x(0),v.y(0));c.scale(v.sx,v.sy);
    for (const [id,region] of regions) {
      for (const {path} of region.parts) {
        c.fillStyle=selected===id?"#238166":"#79b49a";c.fill(path);
        c.strokeStyle="#215448";c.lineWidth=1.15/v.sx;c.stroke(path);
      }
    }
    c.restore();
    flags.forEach(pin=>pin.hidden=true);
    const sorted=regions.sort(([a],[b])=>Number(b===selected)-Number(a===selected));
    for (const [id,region] of sorted) {
      const pin=flags.find(el=>el.dataset.flag===id);
      if (!pin) continue;
      const [lon,lat]=region.center,x=v.x(lon),y=v.y(lat);
      const options=[offsets[id]||[41,-18],[41,20],[-42,-20],[-42,20],[42,-24],[1,-40],[0,41],[58,-12],[-58,12]];
      const positions=options.map(([dx,dy])=>[x+dx*Math.max(.77,factor),y+dy*Math.max(.77,factor)]);
      if (mobile?.[id]) positions.unshift([x+mobile[id][0],y+mobile[id][1]]);
      const point=positions.find(([u,t])=>u>24&&u<v.width-24&&t>21&&t<v.height-21&&
        !occupied.some(([px,py,w,h])=>Math.abs(px-u)<w+26&&Math.abs(py-t)<h+21));
      // Check the full touch target even when the projected position would
      // collide with another flag on a narrow phone.
      let fallback;
      if (!point && (ids.length<=5 || selected===id)) {
        let best=Infinity;
        for (let a=24;a<=v.width-24;a+=5) for (let b=21;b<=v.height-21;b+=5) {
          const distance=(a-x)**2+(b-y)**2;
          if (distance>=best || occupied.some(([px,py,w,h])=>Math.abs(px-a)<w+25&&Math.abs(py-b)<h+20)) continue;
          best=distance;
          fallback=[a,b];
        }
      }
      // A dense region can have more countries than fit legible flags. Every
      // country is in the index; selecting it prioritizes its flag on the map.
      if (!point && ids.length>5 && selected!==id) continue;
      const [u,t]=point||fallback||[Math.max(24,Math.min(v.width-24,x)),Math.max(21,Math.min(v.height-21,y))];
      occupied.push([u,t,24,20]);
      pin.hidden=false;
      pin.style.left=(100*u/v.width)+"%";pin.style.top=(100*t/v.height)+"%";
      c.beginPath();c.moveTo(x,y);c.lineTo(u,t);
      c.lineWidth=intro?5:3.5;c.strokeStyle="#ffffef";c.stroke();
      c.lineWidth=intro?2.3:1.6;c.strokeStyle="#164539";c.stroke();
      c.beginPath();c.arc(x,y,compact?(intro?4:3):5,0,Math.PI*2);c.fillStyle="#103f38";c.fill();c.strokeStyle="#fffef0";c.lineWidth=1.9;c.stroke();
    }
    c.restore();
  };
  atlas.setCamera(0,0,1);
  document.fonts.ready.then(()=>atlas.queue());
}
