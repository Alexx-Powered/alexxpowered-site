// The map overlays share the camera of their respective basemaps.
(() => {
  const TAU = 2 * Math.PI;
  const bounded = n => Math.max(0, Math.min(1, n));
  const mix = (a, b, t) => a + (b - a) * t;
  function line(ctx, points, color, width, close = false) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    if (close) ctx.closePath();
    ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  }
  function surface(ctx, points, fill) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function dot(ctx, [x,y], radius, fill, edge, width = 2) {
    ctx.beginPath(); ctx.arc(x,y,radius,0,TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = width; ctx.stroke(); }
  }
  function label(ctx, text, x, y, color, halo, small) {
    ctx.font = '600 ' + (small ? 18 : 14) + 'px system-ui, "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 3.8; ctx.strokeStyle = halo; ctx.strokeText(text,x,y);
    ctx.fillStyle = color; ctx.fillText(text,x,y);
  }
  const atlasView=cardGeography.atlas;
  const atlasLevels=cardGeography.levels;
  const atlasCities=cardGeography.stops.map(city=>({...city,node:document.getElementById('atlas-city-'+city.id)}));
  const atlasSteps=atlasCities.flatMap(city=>city.wanted?[{city,grade:0,wanted:true},{city,grade:city.grade,wanted:true}]:[{city,grade:city.grade,wanted:false}]);
  const atlasArt=document.querySelector('.atlas-art'), atlasTip=document.querySelector('.atlas-tip');
  const atlasWish=atlasArt.querySelector('.atlas-wish'),atlasHighlight=atlasArt.querySelector('.atlas-highlight');

  function positionAtlasTip(scene,point){
    const w=scene.sheet.clientWidth,h=scene.sheet.clientHeight;
    const scale=Math.max(w/atlasView.w,h/atlasView.h);
    const x=(w-atlasView.w*scale)/2+(point[0]-atlasView.x)*scale;
    const y=(h-atlasView.h*scale)/2+(point[1]-atlasView.y)*scale;
    const padX=(w-scene.el.clientWidth)/2+5,padY=(h-scene.el.clientHeight)/2+5;
    const tw=atlasTip.offsetWidth,th=atlasTip.offsetHeight;
    const left=x+13+tw<=w-padX?x+13:x-13-tw;
    const top=y+15+th<=h-padY?y+15:y-15-th;
    atlasTip.style.left=Math.max(padX,Math.min(w-padX-tw,left))+'px';
    atlasTip.style.top=Math.max(padY,Math.min(h-padY-th,top))+'px';
  }
  function footprint(scene){
    const blank=.70, stepDuration=1.85, hold=1.35;
    const elapsed=scene.time%(blank+atlasSteps.length*stepDuration+hold)-blank;
    const index=reduced.matches?atlasSteps.length:Math.min(atlasSteps.length,Math.floor(elapsed/stepDuration));
    const step=atlasSteps[index], age=elapsed-index*stepDuration;
    const committed=!step || age>=.28,tipVisible=!!step && age<1.30;
    const key=index+'/'+committed+'/'+tipVisible;
    if(scene.atlasKey===key)return;
    scene.atlasKey=key;
    // Reconstruct this frame from the tour, including an entirely empty reset
    // interval. Pausing, jumping ahead or wrapping cannot retain an old city.
    const records=new Map();
    for(let i=0;i<index+(committed?1:0) && i<atlasSteps.length;i++){
      const mark=atlasSteps[i];records.set(mark.city.id,mark);
    }
    atlasArt.classList.toggle('atlas-reset',index<0||reduced.matches);
    for(const city of atlasCities){
      const fill=atlasLevels[records.get(city.id)?.grade||0].color;
      if(city.node.getAttribute('fill')!==fill)city.node.setAttribute('fill',fill);
    }
    const wish=atlasCities.find(city=>records.get(city.id)?.wanted);
    atlasWish.setAttribute('display',wish?'inline':'none');
    atlasHighlight.setAttribute('display',tipVisible?'inline':'none');
    atlasTip.hidden=!tipVisible;
    if(!tipVisible){
      atlasHighlight.removeAttribute('d');
      atlasTip.firstElementChild.textContent='';
      atlasTip.lastElementChild.textContent='';
      return;
    }
    const mark=records.get(step.city.id),grade=mark?.grade||0;
    const state=mark?.wanted?(grade?atlasLevels[grade].name+' · 想去':'想去'):atlasLevels[grade].name;
    atlasHighlight.setAttribute('d',step.city.node.getAttribute('d'));
    atlasTip.firstElementChild.textContent=step.city.name;
    atlasTip.lastElementChild.textContent=state+(mark?.wanted&&!grade?'':' · '+grade+' 分');
    positionAtlasTip(scene,step.city.point);
  }


  const boundary=cardGeography.fence;
  function fence(ctx,{time:t,small}) {
    const cycle=(t+2.9)%8.8, steps=cycle/.61;
    const count=Math.min(boundary.length,1+Math.floor(steps)), closed=steps>=boundary.length;
    const placed=boundary.slice(0,count), last=placed.at(-1);
    ctx.globalAlpha=bounded((8.8-cycle)/.75);
    if(closed)surface(ctx,boundary,'rgba(15,132,92,.23)');
    line(ctx,placed,'#fff9ed',6.4,closed);line(ctx,placed,'#146c51',3.5,closed);
    for(const [x,y] of placed){
      ctx.fillStyle='#296c58';ctx.fillRect(x-3.2,y-3.2,6.4,6.4);
      ctx.fillStyle='#fffcf3';ctx.fillRect(x-1.7,y-1.7,3.4,3.4);
    }
    if(!closed){
      const pulse=steps%1;
      ctx.save();ctx.globalAlpha*=1-pulse;dot(ctx,last,5+12*pulse,null,'#2b8168');ctx.restore();
    }
    if(cycle>5.05){
      const age=cycle-5.05, arrive=bounded(age/.42);
      ctx.save();ctx.translate(337,162-14*(1-arrive)**2);ctx.globalAlpha*=arrive;
      ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-3,-5,-10,-11,-10,-18);
      ctx.arc(0,-18,10,Math.PI,0);ctx.bezierCurveTo(10,-11,3,-5,0,0);
      ctx.fillStyle='#b45233';ctx.fill();ctx.strokeStyle='#fff9eb';ctx.lineWidth=1.7;ctx.stroke();
      dot(ctx,[0,-18],3.2,'#ffedcd');
      label(ctx,'目标点',14,-13,'#7a442e','#fffaf0',small);ctx.restore();
    }
    ctx.globalAlpha=1;
    return !closed ? '绘制围栏 · '+count+' 个顶点' : cycle<5.05 ? '围栏已闭合' : '围栏与目标点已就位';
  }

  // Both coupons share nominal geometry, a camera and a baseline. The signed
  // steps change the shading on the wall, never the dimensions of the cube.
  const sourceLayers=typeof voronCubeLayers==='undefined'?[]:voronCubeLayers;
  const wallProfiles=typeof voronBands==='undefined'?null:voronBands;
  const comparisonProfiles=wallProfiles?[wallProfiles.before,wallProfiles.after]:[];
  const slices=sourceLayers.map(layer=>{
    const rings=layer.walls.map(coords=>{
      const points=[];
      for(let i=0;i<coords.length;i+=2)points.push([coords[i]/100,-coords[i+1]/100]);
      return points;
    });
    return {z:layer.z,rings,fill:layer.fill};
  });

  function inRing(points,[x,y]){
    let inside=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [ax,ay]=points[i],[bx,by]=points[j];
      if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
    }
    return inside;
  }
  function polygon(path,points){
    path.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)path.lineTo(...points[i]);
    path.closePath();
  }
  const surfaces=slices.map(slice=>slice.rings.map(points=>{
    const hole=slice.rings.filter(other=>other!==points&&inRing(other,points[0])).length%2;
    const area=points.reduce((a,[x,y],i)=>{const [bx,by]=points[(i+1)%points.length];return a+x*by-bx*y;},0);
    const winding=Math.sign(area)*(hole?-1:1);
    return points.map(([x,y],i)=>{
      const [bx,by]=points[(i+1)%points.length],dx=bx-x,dy=by-y,len=Math.hypot(dx,dy)||1;
      const nx=winding*dy/len,ny=-winding*dx/len;
      const side=Math.abs(ny)>=Math.abs(nx)?(ny>=0?0:1):(nx>=0?3:2);
      const recess=hole?2:Math.min(2,Math.max(0,14.5-x*nx-y*ny));
      return {nx,ny,side,tone:Math.round(116+25*ny-19*nx-10*recess)};
    });
  }));
  function filament(tone){
    const t=Math.round(Math.max(48,Math.min(199,tone)));
    return 'rgb('+(t-21)+' '+(t+5)+' '+(t+10)+')';
  }
  function modelPair(scene){
    const {canvas}=scene,w=canvas.width,h=canvas.height;
    const cache=scene.printCache??=document.createElement('canvas');
    if(cache.width===w&&cache.height===h&&scene.cameraX===scene.x&&scene.cameraY===scene.y)return cache;
    cache.width=w;cache.height=h;scene.cameraX=scene.x;scene.cameraY=scene.y;
    const ctx=cache.getContext('2d'),half=w/2;
    const a=.77+.51*scene.x,e=.38-.125*scene.y,ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
    const scale=Math.min(half*.92/43,h*.98/47);
    const project=(x,y,z)=>[half/2+(x*ca-y*sa)*scale,h/2+((x*sa+y*ca)*se-(z-15)*ce)*scale];
    // Each contour is shared by three 0.2 mm layers in this lightweight mesh.
    // Subdivide its sides to retain every original wall-step sample.
    for(const [group,slice] of slices.entries()){
      const bottom=group?slices[group-1].z:0, cap=new Path2D();
      const faces=[new Map(),new Map()];
      slice.rings.forEach((points,ringIndex)=>{
        const rows=Array.from({length:4},(_,j)=>points.map(([x,y])=>project(x,y,bottom+(slice.z-bottom)*j/3)));
        polygon(cap,rows[3]);
        for(const [i,{nx,ny,side,tone}] of surfaces[group][ringIndex].entries()){
          if(nx*sa+ny*ca<=0)continue;
          const next=(i+1)%points.length;
          for(let j=0;j<3;j++){
            const layer=group*3+j;
            const quad=[rows[j][i],rows[j][next],rows[j+1][next],rows[j+1][i]];
            for(const [which,profile] of comparisonProfiles.entries()){
              const step=profile[side][layer]??0;
              const shade=Math.round(tone+35*Math.tanh(step/3));
              if(!faces[which].has(shade))faces[which].set(shade,new Path2D());
              polygon(faces[which].get(shade),quad);
            }
          }
        }
      });
      for(let which=0;which<2;which++){
        ctx.setTransform(1,0,0,1,which*half,0);
        for(const [tone,path] of faces[which]){
          ctx.fillStyle=filament(tone);ctx.fill(path);
          // Close antialiasing gaps between adjacent subpixel layer polygons.
          ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.45;ctx.stroke(path);
        }
        ctx.fillStyle=filament(155);ctx.fill(cap,'evenodd');
        if(group===slices.length-1){
          ctx.save();ctx.clip(cap,'evenodd');
          const roads=new Path2D();
          for(const coords of slice.fill){
            for(let i=0;i<coords.length;i+=2){
              const point=project(coords[i]/100,-coords[i+1]/100,slice.z);
              if(i===0)roads.moveTo(...point);else roads.lineTo(...point);
            }
          }
          ctx.strokeStyle='#384e5855';ctx.lineWidth=.35*scale;ctx.stroke(roads);ctx.restore();
        }
      }
    }
    return cache;
  }
  function printing(scene){
    const {ctx,canvas}=scene,w=canvas.width,h=canvas.height;
    if(!w||!h)return;
    const pair=modelPair(scene);
    ctx.clearRect(0,0,w,h);ctx.drawImage(pair,0,0);
    // Low grazing light reveals the same area on both surfaces. The camera
    // stays fixed until the pointer moves.
    const spot=.5+.32*Math.sin(scene.time*Math.PI/5);
    ctx.save();ctx.globalCompositeOperation='source-atop';
    for(let i=0;i<2;i++){
      const left=i*w/2,cx=left+spot*w/2,r=w*.16;
      const light=ctx.createLinearGradient(cx-r,0,cx+r,h*.12);
      light.addColorStop(0,'rgba(227,242,241,0)');light.addColorStop(.5,'rgba(227,242,241,.15)');light.addColorStop(1,'rgba(227,242,241,0)');
      ctx.fillStyle=light;ctx.fillRect(left,0,w/2,h);
    }
    ctx.restore();
  }

  const painters={footprint, layers:printing, fence};
  const targetMapGain=1.10;
  const mapTilt={footprint:{pitch:12,yaw:17},fence:{pitch:6,yaw:10}};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const hoverCapable=matchMedia('(any-hover: hover)');
  const pause=document.querySelector('#pause-scenes');
  let paused=false, timer=0, frame=0, last=0;
  const scenes=[...document.querySelectorAll('[data-scene]')].map(el=>{
    const canvas=el.querySelector('canvas');
    return {el,canvas,ctx:canvas?.getContext('2d'),paint:painters[el.dataset.scene],sheet:el.querySelector('.map-sheet'),reading:el.querySelector('[data-reading]'),visible:true,time:0,small:false,x:0,y:0,targetX:0,targetY:0};
  }).filter(s=>s.paint===footprint || (s.ctx && (s.paint!==printing || (slices.length && wallProfiles))));
  function draw(s) {
    if(s.paint===footprint){footprint(s);return;}
    if(s.paint===printing){printing(s);s.el.classList.add('ready');return;}
    const {ctx,canvas}=s, w=canvas.width,h=canvas.height;
    if(!w||!h)return;
    const k=Math.max(w/440,h/480);
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
    // The campus image and fence share the original map center at (320, 144).
    ctx.setTransform(k,0,0,k,(w-640*k)/2,(h-288*k)/2);ctx.save();
    ctx.lineCap='round';ctx.lineJoin='round';
    const reading=s.paint(ctx,s);
    if(s.reading && s.reading.textContent!==reading)s.reading.textContent=reading;
    ctx.restore();
    s.el.classList.add('ready');
  }
  function resize(s) {
    const dpr=Math.min(devicePixelRatio||1,1.5);
    s.small=s.el.clientWidth<300;
    if(s.sheet){
      const tilt=mapTilt[s.el.dataset.scene];
      const pitch=tilt.pitch*Math.PI/180, yaw=tilt.yaw*Math.PI/180;
      const cornerDepth=(s.sheet.offsetWidth*Math.sin(yaw)*Math.cos(pitch)+s.sheet.offsetHeight*Math.sin(pitch))/2;
      // Perspective gain is distance / (distance - depth) at the nearest corner.
      s.perspective=cornerDepth*targetMapGain/(targetMapGain-1);
    }
    if(s.paint===footprint){
      const scale=Math.max(s.sheet.clientWidth/atlasView.w,s.sheet.clientHeight/atlasView.h);
      atlasTip.style.maxWidth=Math.max(0,s.el.clientWidth-10)+'px';
      atlasWish.setAttribute('stroke-width',Math.max(1.1,Math.min(1.6,1.25+.1*Math.log2(scale))).toFixed(3));
      s.atlasKey=null;s.el.classList.add('ready');
    }else{
      s.canvas.width=Math.round(s.canvas.clientWidth*dpr);s.canvas.height=Math.round(s.canvas.clientHeight*dpr);
    }
    draw(s);
  }
  function tick(now) {
    const dt=last?Math.min((now-last)/1000,.15):0;last=now;
    for(const s of scenes)if(s.visible){
      s.time+=dt;
      const blend=1-Math.exp(-dt*9);
      s.x=Math.abs(s.targetX-s.x)<.0005?s.targetX:mix(s.x,s.targetX,blend);
      s.y=Math.abs(s.targetY-s.y)<.0005?s.targetY:mix(s.y,s.targetY,blend);
      draw(s);
    }
    timer=setTimeout(()=>{frame=requestAnimationFrame(tick);},40);
  }
  function schedule() {
    document.documentElement.dataset.waterMotion=paused||document.hidden?'paused':'playing';
    clearTimeout(timer);cancelAnimationFrame(frame);last=0;
    if(!paused&&!reduced.matches&&!document.hidden&&scenes.some(s=>s.visible))frame=requestAnimationFrame(tick);
  }
  const byElement=new Map(scenes.map(s=>[s.el,s]));
  function neutral(s){
    s.targetX=0;s.targetY=0;
    if(s.sheet)s.sheet.style.transform='none';
  }
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){const s=byElement.get(entry.target);s.visible=entry.isIntersecting;if(!s.visible)neutral(s);}
    schedule();
  });
  const sizes=new ResizeObserver(entries=>{for(const entry of entries)resize(byElement.get(entry.target));});
  for(const s of scenes){
    observer.observe(s.el);sizes.observe(s.el);resize(s);
    // Include the map credit in the hover region even though it is a sibling link.
    const card=s.el.closest(s.sheet?'li':'.project');
    function mouseOn(e){
      if(e.pointerType!=='mouse'||!hoverCapable.matches||reduced.matches||paused)return;
      const box=s.el.getBoundingClientRect();
      const x=e.clientX-box.left, y=e.clientY-box.top;
      if(s.sheet){
        if(x<0||y<0||x>=box.width||y>=box.height){neutral(s);return;}
        const tilt=mapTilt[s.el.dataset.scene];
        // In CSS, positive X rotation lifts the bottom and negative Y rotation lifts the right.
        const pitch=(2*y/box.height-1)*tilt.pitch;
        const yaw=(1-2*x/box.width)*tilt.yaw;
        s.sheet.style.transform='perspective('+s.perspective.toFixed(2)+'px) rotateX('+pitch.toFixed(2)+'deg) rotateY('+yaw.toFixed(2)+'deg)';
        return;
      }
      s.targetX=1-2*bounded(x/box.width);
      s.targetY=1-2*bounded(y/box.height);
    }
    card.addEventListener('pointerenter',mouseOn);
    card.addEventListener('pointermove',mouseOn);
    card.addEventListener('pointerleave',()=>neutral(s));
    card.addEventListener('pointercancel',()=>neutral(s));
    card.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')neutral(s);});
  }
  function setPreference(){pause.hidden=reduced.matches||!scenes.length;for(const s of scenes){neutral(s);s.x=0;s.y=0;draw(s);}schedule();}
  pause.addEventListener('click',()=>{paused=!paused;pause.textContent=paused?'继续动效':'暂停动效';schedule();});
  reduced.addEventListener('change',setPreference);
  function resetPointers(){for(const s of scenes){neutral(s);s.x=0;s.y=0;if(s.visible)draw(s);}}
  window.addEventListener('blur',resetPointers);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)resetPointers();schedule();});
  window.addEventListener('pagehide',()=>{clearTimeout(timer);cancelAnimationFrame(frame);});
  window.addEventListener('pageshow',schedule);
  setPreference();
})();
