'use strict';
function activeInSlice(e){
  if(!e?.pos||e.id===0)return false;
  if(e.box)return e.box[2]<=opt.high&&e.box[5]>=opt.low;
  return e.pos[2]>=opt.low&&e.pos[2]<=opt.high;
}
function projection(e,cam){
  const p=e.pos.slice(0,3);p[2]=clamp(p[2],opt.low,opt.high);
  return cam.project(p);
}
function paintOverlay(cam){
  const w=cam.w,h=cam.h,ctx=overlay.getContext('2d');
  ctx.setTransform(overlay.width/w,0,0,overlay.height/h,0,0);
  ctx.clearRect(0,0,w,h);
  if(walk.enabled)paintWalk(ctx,cam);
  const scene=state.level,e=scene.entities[opt.entity],related=new Set();
  const edges=e&&state.trace?selectionEdges(e):[];
  for(const edge of edges){related.add(edge.from);related.add(edge.to);}
  const cueActive=state.cue&&state.trace&&!opt.solo;
  if(cueActive){
    const drawn=new Set();
    for(const {to} of edges){
      const dest=scene.entities[to];
      if(!dest?.box||drawn.has(to)||!activeInSlice(dest))continue;
      drawn.add(to);
      ctx.strokeStyle='#ffe199';ctx.fillStyle='#ffc96524';ctx.lineWidth=1.5;
      const model=scene.models[dest.model];
      for(const f of scene.faces.slice(model.first,model.first+model.count)){
        if(f.points.every(v=>v[2]>opt.high)||f.points.every(v=>v[2]<opt.low))continue;
        const pts=f.points.map(v=>cam.project(v));
        if(pts.some(v=>v[2]<=0))continue;
        ctx.beginPath();for(const p of pts)ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fill();ctx.stroke();
      }
    }
  }
  const grouped=new Set(state.selected?.ids||[]);
  const clusters=[];
  const cap=Math.max(9,Math.round(w*h/28500));
  for(const k of ['start','exit','encounter','trigger','pickup','use','script','light','other']){
    const group=scene.groups[k].filter(t=>activeInSlice(t)&&(t===e||!opt.solo&&(visible.has(k)&&!cueActive&&(!walk.enabled||$('layerOverlay').checked)||related.has(t.id)||grouped.has(t.id))));
    const dots=group.map(t=>[t,...projection(t,cam)]).filter(([,x,y,r])=>r>0&&x>0&&y>0&&x<w&&y<h);
    const size=clamp(63+Math.max(0,dots.length-cap)*.66+(1-cam.zoom)*13,29,115);
    const local=[];
    for(const [t,x,y] of dots){
      const selected=t===e,linked=related.has(t.id);
      const range=linked?26:size;
      let near=null,d=range;
      if(!selected)for(const m of local){
        if(m.selected||m.linked!==linked)continue;
        const dist=Math.hypot(x-m.x,y-m.y);
        if(dist<d){near=m;d=dist;}
      }
      if(near){
        near.ids.push(t.id);
        near.x+=(x-near.x)/near.ids.length;near.y+=(y-near.y)/near.ids.length;
      }else local.push({x,y,ids:[t.id],k,selected,linked});
    }
    clusters.push(...local);
  }
  // Keep each symbol close to its anchor and move competing symbols off the anchor.
  const placed=[];
  const priority=m=>m.selected?0:m.linked?1:m.k==='start'||m.k==='exit'?2:3;
  clusters.sort((a,b)=>priority(a)-priority(b));
  const byId=new Map();
  for(const m of clusters){
    let best=Infinity;
    const place=(x,y,dist)=>{
      if(x<16||x>w-18||y<19||y>h-16)return;
      let cost=dist;
      if(y<73&&Math.abs(x-w/2)<202||y>h-83&&Math.abs(x-w/2)<220||x>w-70&&y>h-313||x>w-99&&y<105||x<72&&y<72)cost+=60;
      for(const q of placed){
        const dx=x-q.px,dy=y-q.py;
        if(Math.abs(dx)>41||Math.abs(dy)>41)continue;
        const penalty=Math.max(0,(m.ids.length+q.ids.length>2?34:30)-Math.hypot(dx,dy));
        cost+=penalty*penalty*3;
      }
      if(cost<best){best=cost;m.px=x;m.py=y;}
    };
    place(m.x,m.y-19,0);
    for(let r=0;best>r*5&&r<5;r++){
      const radius=20+r*10;
      for(let j=0;j<12;j++){
        const angle=(j%2?1:-1)*Math.ceil(j/2)*Math.PI/6;
        place(m.x+Math.sin(angle)*radius,m.y-Math.cos(angle)*radius,4+r*9+j);
      }
    }
    if(best===Infinity||best>310&&!m.linked&&!m.selected){
      const q=placed.filter(t=>!t.selected&&!t.linked).sort((a,b)=>Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(b.x-m.x,b.y-m.y))[0];
      if(q){q.ids.push(...m.ids);continue;}
      m.px=clamp(m.x,16,w-16);m.py=clamp(m.y,20,h-16);
    }
    placed.push(m);
    for(const id of m.ids)byId.set(id,m);
  }
  if(edges.length){
    const drawn=new Set();
    for(const {from,to} of edges){
      const a=byId.get(from),b=byId.get(to);
      if(!a||!b||a===b||drawn.has(a.ids[0]+'-'+b.ids[0]))continue;
      drawn.add(a.ids[0]+'-'+b.ids[0]);
      const dx=b.px-a.px,dy=b.py-a.py,d=Math.hypot(dx,dy);
      if(d<28)continue;
      ctx.save();ctx.translate(a.px,a.py);ctx.rotate(Math.atan2(dy,dx));
      const color=to===opt.entity?'#85d3ff':'#ffe092';
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(d-15,0);
      ctx.strokeStyle='#101317ca';ctx.lineWidth=4;ctx.stroke();
      ctx.setLineDash([6,3]);ctx.lineWidth=1.8;ctx.strokeStyle=color;ctx.stroke();ctx.setLineDash([]);
      ctx.beginPath();ctx.moveTo(d-14,0);ctx.lineTo(d-22,-4);ctx.lineTo(d-22,4);ctx.closePath();
      ctx.fillStyle=color;ctx.fill();ctx.restore();
    }
  }
  const root=$('pins');
  while(root.children.length>placed.length)root.lastChild.remove();
  for(let j=0;j<placed.length;j++){
    const m=placed[j],color=BSP.kinds[m.k][2],t=scene.entities[m.ids[0]],n=m.ids.length;
    ctx.beginPath();ctx.moveTo(m.px,m.py);ctx.lineTo(m.x,m.y);
    ctx.lineWidth=2.5;ctx.strokeStyle='#101216b0';ctx.stroke();ctx.lineWidth=1.3;ctx.strokeStyle=color;ctx.stroke();
    ctx.beginPath();ctx.arc(m.x,m.y,2.35,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
    ctx.lineWidth=1;ctx.strokeStyle='#101010';ctx.stroke();
    let el=root.children[j];
    if(!el){
      el=document.createElement('button');el.className='pin';el.dataset.pin=j;root.appendChild(el);
      el.addEventListener('pointerenter',()=>hoverPin(+el.dataset.pin));
      el.addEventListener('pointerleave',()=>$('hover').hidden=true);
    }
    const key=m.k+'-'+n;
    if(el.dataset.key!==key){
      el.dataset.key=key;el.innerHTML=icon(BSP.kinds[m.k][1])+(n>1?'<small>'+n+'</small>':'');
      el.style.setProperty('--color',color);
    }
    el.classList.toggle('selected',m.selected);el.classList.toggle('related',m.linked);
    el.setAttribute('aria-label',n>1?n+' nearby records, '+category(m.k):t.title+' #'+t.id);
    el.style.transform='translate('+Math.round(m.px)+'px,'+Math.round(m.py)+'px)';
  }
  state.markers=placed;
}
function hoverPin(j){
  const m=state.markers[j];if(!m||viewport.classList.contains('dragging'))return;
  const box=$('hover'),es=m.ids.map(i=>state.level.entities[i]),e=es[0];
  const text=es.length===1?'<b>'+esc(e.title)+'</b><code>#'+e.id+' · '+esc(sublabel(e))+'</code>':
    '<b>'+es.length+' nearby records</b><code>'+esc([...new Set(es.map(v=>v.title))].slice(0,4).join(' · '))+'</code>';
  box.innerHTML=text;box.hidden=false;
  box.style.left=clamp(m.px-box.offsetWidth/2,5,state.cam.w-box.offsetWidth-5)+'px';
  box.style.top=(m.py<box.offsetHeight+33?m.py+21:m.py-box.offsetHeight-21)+'px';
}
async function saveImage(){
  const {cam,level,markers}=state;
  const image=document.createElement('canvas');image.width=canvas.width;image.height=canvas.height;
  const ctx=image.getContext('2d');
  ctx.fillStyle='#12171c';ctx.fillRect(0,0,image.width,image.height);
  for(const c of [grid,canvas,overlay])ctx.drawImage(c,0,0);
  ctx.scale(image.width/cam.w,image.height/cam.h);
  const symbols={};
  await Promise.all([...new Set(markers.map(m=>m.k))].map(async k=>{
    const glyph=new Image();
    glyph.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(icon(BSP.kinds[k][1]).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" stroke-width="2.45" ').replace('currentColor','#10151a'));
    await glyph.decode();symbols[k]=glyph;
  }));
  for(const {px,py,k,ids} of markers){
    ctx.fillStyle=BSP.kinds[k][2];ctx.beginPath();ctx.arc(px,py,12,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#161a1e';ctx.lineWidth=2;ctx.stroke();
    ctx.drawImage(symbols[k],px-7,py-7,14,14);
    if(ids.length>1){
      ctx.fillStyle='#161a1e';ctx.fillRect(px+5,py-20,18,14);
      ctx.font='bold 11px Segoe UI';ctx.fillStyle='#fff';ctx.textAlign='center';ctx.fillText(String(ids.length),px+14,py-9);
    }
  }
  ctx.textAlign='left';ctx.font='bold 18px Segoe UI';ctx.fillStyle='#eef0f2';ctx.fillText(level.record.name,18,30);
  ctx.font='13px Consolas';ctx.fillStyle='#ffac69';ctx.fillText(level.record.id+'.bsp   /   Z '+opt.low+' to '+opt.high,18,52);
  const a=document.createElement('a');a.href=image.toDataURL();a.download=level.record.id+'-'+state.view+'.png';a.click();
}
