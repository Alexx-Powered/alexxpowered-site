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

  // The signed displacement changes the geometry; localShrink supplies the physical colour.
  const sourceLayers=typeof voronCubeLayers==='undefined'?[]:voronCubeLayers;
  const field=typeof voronField==='undefined'?null:voronField;
  let fields;
  const displacementGain=32;
  const gridCells=field?field.size**2:0;
  const settledRings=new WeakMap();
  const stableTextures=new WeakMap();
  const temporaryTexture=document.createElement('canvas');
  async function inflate(packed){
    const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Response(stream).arrayBuffer();
  }
  async function unpackToolpath(){
    const view=new DataView(await inflate(voronToolpath));
    let offset=0;
    function unsigned16(){const v=view.getUint16(offset,true);offset+=2;return v;}
    function signed16(){const v=view.getInt16(offset,true);offset+=2;return v;}
    function signed32(){const v=view.getInt32(offset,true);offset+=4;return v;}
    for(const slice of slices){
      slice.roads=Array.from({length:unsigned16()},()=>{
        const width=view.getUint8(offset++);
        const vertices=new Int32Array(3*unsigned16());
        let x=0,y=0,time=0;
        for(let i=0;i<vertices.length;i+=3){
          vertices[i]=(x+=signed16());vertices[i+1]=(y+=signed16());
          vertices[i+2]=(time+=unsigned16());
        }
        return {width,vertices};
      });
      slice.moves=Array.from({length:unsigned16()},()=>[
        signed32(),signed32(),signed16(),signed16(),signed16(),signed16(),signed16(),signed16()
      ]);
    }
    if(offset!==view.byteLength)throw Error('Unmatched Voron toolpath');
  }
  async function unpackField(){
    const data=new Uint8Array(await inflate(field.packed));
    const cells=3*gridCells;let offset=0;
    const result=field.times.map(times=>{
      let prev=new Uint8Array(cells);
      const frames=Array.from({length:times.length+1},()=>{
        const next=prev.slice();
        for(let i=0;i<cells;){
          if(offset>=data.length)throw Error('Incomplete shrink field');
          const code=data[offset++],end=i+(code&127)+1;
          if(end>cells)throw Error('Invalid shrink frame');
          if(code&128)i=end;
          else while(i<end){next[i]=(prev[i]+data[offset++])&255;i++;}
        }
        prev=next;return next;
      });
      return {smooth:frames.pop(),raw:frames};
    });
    if(offset!==data.length||result.length!==slices.length)throw Error('Unmatched shrink field');
    return result;
  }
  function gridAt(index,clock){
    const times=field.times[index],frames=fields[index].raw,age=clock-field.starts[index];
    if(age>=times.at(-1))return frames.at(-1);
    if(age<=0)return frames[0];
    const end=times.findIndex(t=>t>=age);
    const f=(age-times[end-1])/(times[end]-times[end-1]);
    return frames[end-1].map((v,j)=>Math.round(mix(v,frames[end][j],f)));
  }
  function gridLocation(x,y){
    // Renderer +Y points toward the viewer; the sampled G-code grid uses machine +Y.
    const n=field.size,u=bounded((x+15)/30)*(n-1),v=bounded((15-y)/30)*(n-1);
    const col=Math.min(n-2,Math.floor(u)),row=Math.min(n-2,Math.floor(v)),k=row*n+col;
    return {k,u:u-col,v:v-row};
  }
  function fieldValue(grid,{k,u,v},channel=0){
    k+=channel*gridCells;
    const n=field.size;
    return mix(mix(grid[k],grid[k+1],u),mix(grid[k+n],grid[k+n+1],u),v);
  }
  function shifted(grid,x,y,location,weight=1){
    const mm=displacementGain*field.offsetMm*weight;
    return [x-(fieldValue(grid,location,1)-128)*mm,y+(fieldValue(grid,location,2)-128)*mm];
  }
  function colorIndex(value){
    return Math.round(256*bounded((value*field.quantum-field.range.min)/(field.range.max-field.range.min)));
  }
  function hex(value){return '#'+value.toString(16).padStart(6,'0');}
  const palette=field?.colors.map(hex);
  // Match the native tool's palette interpolation. Lighting changes only face brightness.
  const shaded=field?.colors.map(c=>Array.from({length:9},(_,i)=>{
    const gain=.72+i*.035;
    return 'rgb('+[c>>16,(c>>8)&255,c&255].map(k=>Math.round(k*gain)).join(' ')+')';
  }));
  const slices=sourceLayers.map(layer=>{
    const rings=layer.walls.map(coords=>{
      const points=[];
      for(let i=0;i<coords.length;i+=2)points.push([coords[i]/100,-coords[i+1]/100]);
      return points;
    });
    return {...layer,rings};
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
  const surfaces=field?slices.map(slice=>slice.rings.map(points=>{
    const hole=slice.rings.filter(other=>other!==points&&inRing(other,points[0])).length%2;
    const area=points.reduce((a,[x,y],i)=>{const [bx,by]=points[(i+1)%points.length];return a+x*by-bx*y;},0);
    const winding=Math.sign(area)*(hole?-1:1);
    return points.flatMap(([x,y],i)=>{
      const [bx,by]=points[(i+1)%points.length],dx=bx-x,dy=by-y,len=Math.hypot(dx,dy)||1;
      const nx=winding*dy/len,ny=-winding*dx/len;
      const recess=hole?2:Math.min(2,Math.max(0,14.5-x*nx-y*ny));
      const light=Math.round(bounded((Math.round(116+25*ny-19*nx-10*recess)-80)/80)*8);
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/1.6));
      return Array.from({length:steps},(_,j)=>{
        const px=x+dx*j/steps,py=y+dy*j/steps;
        return {x:px,y:py,location:gridLocation(px,py),mid:gridLocation(px+dx/(2*steps),py+dy/(2*steps)),nx,ny,light};
      });
    });
  })):[];
  const printSpeed=200;
  const printEnd=field?.starts.at(-1)??0;
  const cooledAt=field?Math.max(printEnd,...field.times.map((times,i)=>field.starts[i]+times.at(-1))):0;
  const cycleSeconds=cooledAt/printSpeed+4;
  function printFrame(time,still){
    const elapsed=still?cycleSeconds:time%cycleSeconds;
    const clock=Math.min(cooledAt,elapsed*printSpeed);
    if(clock>=printEnd){
      const settledFor=elapsed-cooledAt/printSpeed;
      return {clock,count:slices.length,cooled:clock>=cooledAt,compare:bounded((settledFor-1)/.7)};
    }
    // Use the same cumulative layer times as both the nozzle and the PETG solver.
    let lo=0,hi=slices.length;
    while(lo+1<hi){
      const mid=(lo+hi)>>>1;
      if(field.starts[mid]<=clock)lo=mid;else hi=mid;
    }
    return {clock,count:lo,compare:0};
  }

  function printView(scene){
    const w=scene.canvas.width,h=scene.canvas.height;
    const a=.77+.51*scene.x,e=.44-.125*scene.y;
    const sa=Math.sin(a),ca=Math.cos(a),se=Math.sin(e),ce=Math.cos(e);
    const scale=Math.min(w*.93/45,h*.96/56);
    const ground=h/2+(30*ce+8)*scale/2;
    const project=(x,y,z)=>[w/2+(x*ca-y*sa)*scale,ground+((x*sa+y*ca)*se-z*ce)*scale];
    return {project,sa,ca,scale};
  }
  function layerRings(index,grid,stable){
    if(stable&&settledRings.has(grid))return settledRings.get(grid);
    const rings=surfaces[index].map(ring=>ring.map(({x,y,location,mid,nx,ny,light})=>{
      const [px,py]=shifted(grid,x,y,location);
      const bucket=4*Math.round(colorIndex(fieldValue(grid,mid))/4);
      return {x:px,y:py,nx,ny,color:shaded[bucket][light]};
    }));
    if(stable)settledRings.set(grid,rings);
    return rings;
  }
  function capAt(rings,z,view){
    const cap=new Path2D();
    for(const ring of rings)polygon(cap,ring.map(({x,y})=>view.project(x,y,z)));
    return cap;
  }
  function fieldCap(ctx,cap,z,grid,view,stable){
    let tile=stable&&stableTextures.get(grid);
    if(!tile){
      tile=stable?document.createElement('canvas'):temporaryTexture;
      const n=field.size;
      if(tile.width!==n||tile.height!==n){tile.width=n;tile.height=n;}
      const tc=tile.getContext('2d'),pixels=tc.createImageData(n,n);
      for(let j=0;j<gridCells;j++){
        const c=field.colors[colorIndex(grid[j])],k=j*4;
        pixels.data[k]=c>>16;pixels.data[k+1]=(c>>8)&255;pixels.data[k+2]=c&255;pixels.data[k+3]=255;
      }
      tc.putImageData(pixels,0,0);
      if(stable)stableTextures.set(grid,tile);
    }
    const origin=view.project(0,0,z),px=view.project(1,0,z),py=view.project(0,-1,z);
    ctx.save();ctx.clip(cap,'evenodd');ctx.transform(px[0]-origin[0],px[1]-origin[1],py[0]-origin[0],py[1]-origin[1],...origin);
    const pad=15/(field.size-1);
    ctx.drawImage(tile,-15-pad,-15-pad,30+2*pad,30+2*pad);ctx.restore();
  }
  function coloredLayer(ctx,index,view,grid,stable){
    const slice=slices[index],bottom=index?slices[index-1].z:0,faces=new Map();
    const rings=layerRings(index,grid,stable),cap=capAt(rings,slice.z,view);
    rings.forEach(points=>{
      points.forEach(({x,y,nx,ny,color},i)=>{
        if(nx*view.sa+ny*view.ca<=0)return;
        const next=points[(i+1)%points.length];
        if(!faces.has(color))faces.set(color,new Path2D());
        polygon(faces.get(color),[view.project(x,y,slice.z),view.project(next.x,next.y,slice.z),
          view.project(next.x,next.y,bottom),view.project(x,y,bottom)]);
      });
    });
    for(const [color,path] of faces){
      ctx.fillStyle=color;ctx.fill(path);ctx.lineWidth=.4;ctx.strokeStyle=color;ctx.stroke(path);
    }
    fieldCap(ctx,cap,slice.z,grid,view,stable);
    return cap;
  }
  function printedBody(scene,count,view,smooth){
    const {width,height}=scene.canvas,key=smooth?'smoothBody':'rawBody';
    const cache=scene[key]??={canvas:document.createElement('canvas'),count:0};
    if(cache.canvas.width!==width||cache.canvas.height!==height||cache.x!==scene.x||cache.y!==scene.y||count<cache.count){
      cache.canvas.width=width;cache.canvas.height=height;cache.count=0;cache.x=scene.x;cache.y=scene.y;
    }
    const ctx=cache.canvas.getContext('2d');
    while(cache.count<count){
      const i=cache.count++;
      coloredLayer(ctx,i,view,smooth?fields[i].smooth:fields[i].raw.at(-1),true);
    }
    return cache.canvas;
  }
  function coloredRoad(bins,x,y,ex,ey,z,width,grid,view,age0,age1){
    const steps=Math.max(1,Math.ceil(Math.hypot(ex-x,ey-y)/1.5));
    // At the deposition front the filament still meets the commanded nozzle position.
    const weight=age=>bounded(age/1000);
    let start=view.project(...shifted(grid,x,y,gridLocation(x,y),weight(age0)),z);
    for(let j=0;j<steps;j++){
      const mid=(j+.5)/steps,f=(j+1)/steps,px=mix(x,ex,f),py=mix(y,ey,f);
      const endWeight=Number.isFinite(age0)?weight(mix(age0,age1,f)):1;
      const end=view.project(...shifted(grid,px,py,gridLocation(px,py),endWeight),z);
      const color=age0<180?0:4*Math.round(colorIndex(fieldValue(grid,gridLocation(mix(x,ex,mid),mix(y,ey,mid))))/4);
      const key=width*257+color;
      if(!bins.has(key))bins.set(key,{path:new Path2D(),width,color});
      const {path}=bins.get(key);
      path.moveTo(...start);path.lineTo(...end);start=end;
    }
  }
  function traceLayer(ctx,slice,view,time,grid){
    const bins=new Map();let tip=null,heldTime=-Infinity;
    for(const {width,vertices:v} of slice.roads){
      if(v[2]>time)break;
      for(let i=3;i<v.length;i+=3){
        const t0=v[i-1],t1=v[i+2],f=bounded((time-t0)/(t1-t0||1));
        const x=v[i-3]/100,y=-v[i-2]/100,ex=mix(x,v[i]/100,f),ey=mix(y,-v[i+1]/100,f);
        coloredRoad(bins,x,y,ex,ey,slice.z,width,grid,view,time-t0,Math.max(0,time-t1));
        if(time>=t0&&time<=t1){heldTime=time;tip=view.project(ex,ey,slice.z);break;}
      }
      if(Number.isFinite(time)&&v.at(-1)<=time){heldTime=v.at(-1);tip=view.project(v.at(-3)/100,-v.at(-2)/100,slice.z);}
    }
    ctx.lineJoin=ctx.lineCap='round';
    for(const {path,width,color} of bins.values()){
      ctx.lineWidth=Math.max(.55,view.scale*width/100*.82);ctx.strokeStyle=palette[color];ctx.stroke(path);
    }
    if(Number.isFinite(time)){
      // Prefer the latest commanded position, including non-extruding travel and waits.
      for(const move of slice.moves){
        if(move[0]>time)break;
        if(move[1]<heldTime)continue;
        const f=bounded((time-move[0])/(move[1]-move[0]||1));
        tip=view.project(mix(move[2],move[5],f)/100,-mix(move[3],move[6],f)/100,mix(move[4],move[7],f)/100);
      }
    }
    return tip;
  }
  function nozzle(ctx,tip,scale){
    // All dimensions refer to the tip at (0,0), on the current extrusion.
    ctx.save();ctx.translate(...tip);ctx.scale(scale,scale);
    surface(ctx,[[-1.4,-2.25],[1.35,-2.25],[.22,-.15],[0,0]],'#e5af66');
    surface(ctx,[[.18,-2.25],[1.35,-2.25],[.22,-.15],[0,0]],'#ac7546');
    surface(ctx,[[-2.65,-4.5],[1.45,-4.95],[2.7,-4.35],[2.7,-2.65],[-1.55,-2.2],[-2.65,-2.85]],'#b2835c');
    surface(ctx,[[1.4,-4.88],[2.7,-4.35],[2.7,-2.65],[1.4,-3.08]],'#836451');
    line(ctx,[[-2.55,-4.48],[1.43,-4.9],[2.58,-4.36]],'#f0d5ab',.26);
    ctx.fillStyle='#93a6a8';ctx.fillRect(-1,-7.2,2,2.65);
    for(let i=0;i<3;i++){
      const y=-5.35-i*.55;
      line(ctx,[[-1.75,y],[1.65,y-.23]],'#b9c6c4',.35);
    }
    surface(ctx,[[-3.1,-9.15],[1.5,-9.65],[3.0,-8.9],[3.0,-7.05],[-1.6,-6.55],[-3.1,-7.3]],'#495e68');
    surface(ctx,[[-3.1,-9.15],[1.5,-9.65],[3,-8.9],[-1.65,-8.35]],'#879a9e');
    line(ctx,[[-3.05,-9.1],[1.45,-9.6],[2.85,-8.9]],'#b8c8c7',.22);
    dot(ctx,[.8,-7.85],.66,'#243942','#9aabad',.18);
    dot(ctx,[.8,-7.85],.21,'#849597');
    ctx.restore();
  }
  function printing(scene){
    const {ctx,canvas}=scene,w=canvas.width,h=canvas.height;
    if(!w||!h)return;
    const state=printFrame(scene.time,reduced.matches),view=printView(scene);
    const {clock}=state,active=slices[state.count];
    ctx.clearRect(0,0,w,h);
    ctx.save();
    function drawMaterial(ctx,smooth){
      let stable=0;
      while(stable<state.count&&(smooth||clock>=field.starts[stable]+field.times[stable].at(-1)))stable++;
      ctx.drawImage(printedBody(scene,stable,view,smooth),0,0);
      let grid,cap;
      for(let i=stable;i<state.count;i++){
        grid=gridAt(i,clock);cap=coloredLayer(ctx,i,view,grid,false);
      }
      const last=state.count-1,top=slices[last];
      if(top){
        grid??=smooth?fields[last].smooth:fields[last].raw.at(-1);
        cap??=capAt(layerRings(last,grid,true),top.z,view);ctx.fillStyle='rgba(15,26,40,.63)';ctx.fill(cap,'evenodd');
        traceLayer(ctx,top,view,Infinity,grid);
      }
    }
    if(state.compare>0&&state.compare<1){
      // Blend two complete silhouettes once, including their transparent edges.
      const buffer=scene.compareBuffer??=document.createElement('canvas');
      if(buffer.width!==w||buffer.height!==h){buffer.width=w;buffer.height=h;}
      const staging=buffer.getContext('2d');
      for(const smooth of [false,true]){
        staging.clearRect(0,0,w,h);drawMaterial(staging,smooth);
        ctx.globalAlpha=smooth?state.compare:1-state.compare;
        ctx.globalCompositeOperation=smooth?'lighter':'source-over';
        ctx.drawImage(buffer,0,0);
      }
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    }else drawMaterial(ctx,state.compare===1);
    if(active){
      const tip=traceLayer(ctx,active,view,(clock-field.starts[state.count])*1000,gridAt(state.count,clock));
      if(tip)nozzle(ctx,tip,view.scale);
    }
    const floor=view.project(0,0,0);
    ctx.globalCompositeOperation='destination-over';
    ctx.fillStyle='#101d245e';ctx.beginPath();ctx.ellipse(floor[0],floor[1]+view.scale,20*view.scale,7.2*view.scale,0,0,TAU);ctx.fill();
    ctx.restore();
    let reading;
    if(state.compare>0)reading='平滑 65 档 · 冷却完成';
    else if(active)reading='打印中 · '+(state.count+1)+'/'+slices.length+' 层';
    else reading=state.cooled?'原始切片 · 冷却完成':'原始切片 · 冷却中';
    if(scene.reading.textContent!==reading)scene.reading.textContent=reading;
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
  }).filter(s=>s.paint===footprint || (s.ctx && (s.paint!==printing || (slices.length && field))));
  function draw(s) {
    if(s.paint===footprint){footprint(s);return;}
    if(s.paint===printing){if(fields){printing(s);s.el.classList.add('ready');}return;}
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
    const elapsed=last?(now-last)/1000:0,dt=Math.min(elapsed,.15);last=now;
    for(const s of scenes)if(s.visible){
      s.time+=s.paint===printing?(fields?elapsed:0):dt;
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
  const printScene=scenes.find(s=>s.paint===printing);
  if(printScene&&typeof DecompressionStream==='function'){
    Promise.all([unpackField(),unpackToolpath()]).then(([decoded])=>{
      fields=decoded;
      const labels=printScene.el.querySelectorAll('.shrink-legend span');
      labels[0].textContent='≤'+field.range.min.toFixed(1);
      labels[2].textContent='≥'+field.range.max.toFixed(1);
      draw(printScene);
    }).catch(()=>{ /* Keep the finished colour poster if the compressed asset cannot be decoded. */ });
  }
  setPreference();
})();
