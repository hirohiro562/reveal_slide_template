// =====================================================================
// demo-karman.js: カルマン渦の表示(計算は karman-solver.js)
//   色 = 渦度(差し色: 反時計回り、濃色: 時計回り)、動く点 = 流れに乗る粒子
//   HTML: <div class="vw glass" data-demo="karman"> の中を data-role で探す
//     flow(canvas)/ re(スライダー)/ re-out / st / cd / play / reset
//     data-t="particles" は表示の ON / OFF
//   CSS : css/demos.css の .kv(canvas)と .vk(パネル)
// =====================================================================
document.querySelectorAll('[data-demo=karman]').forEach(box=>{
  const el = role=>box.querySelector(`[data-role=${role}]`);
  const cv = el('flow'), g = cv.getContext('2d'), re = el('re');

  // ----- 設定 -----
  const SUB = 8;          // 1 フレームあたりの計算ステップ数(重いときは減らす)
  const NP = 200;         // 粒子の数
  const WMAX = 3;         // 色が最も濃くなる渦度(U/D で割った値)

  const sim = createKarman({Re:+re.value}), {NX,NY,D,CX,CY,U,ux,uy,solid} = sim;
  const K = cv.width/NX;                              // 格子 1 つの幅 [画素]
  const X = x=>(x+.5)*K, Y = y=>cv.height-(y+.5)*K;   // 格子の座標 → canvas の座標
  const show = {}; let running = true, cd = null;

  // ----- 色 -----
  const C = {}; let lut;
  const rgb = hex=>{ const h = hex.replace('#',''); return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)); };
  const mix = (a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
  function setColors(){
    Object.assign(C,TPL.colors(box));
    const mid = rgb(C.bg), neg = mix(rgb(C.main),mid,.45), pos = rgb(C.accent);
    lut = Array.from({length:256},(_,i)=>{ const t = i/255; return t<.5 ? mix(neg,mid,t*2) : mix(mid,pos,t*2-1); });
  }
  setColors(); TPL.onTheme(setColors);

  // ----- 渦度 ∂v/∂x - ∂u/∂y を色で塗る(格子点 1 つを 1 画素にした画像を拡大する) -----
  const img = document.createElement('canvas'); img.width = NX; img.height = NY;
  const ig = img.getContext('2d'), px = ig.createImageData(NX,NY);
  function drawW(){
    const s = 127.5*D/U/WMAX;
    for(let y=0;y<NY;y++) for(let x=0;x<NX;x++){
      const k = y*NX+x, edge = x<2 || x>NX-3 || y<2 || y>NY-3;
      const w = edge ? 0 : (uy[k+1]-uy[k-1]-ux[k+NX]+ux[k-NX])/2;
      const c = lut[Math.max(0,Math.min(255,Math.round(127.5+w*s)))], q = 4*((NY-1-y)*NX+x);
      px.data[q] = c[0]; px.data[q+1] = c[1]; px.data[q+2] = c[2]; px.data[q+3] = 255;
    }
    ig.putImageData(px,0,0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img,2,2,NX-4,NY-4,0,0,cv.width,cv.height);   // 端の 2 点は境界条件用なので描かない
  }

  // ----- 粒子(計算した流速のとおりに動かす。右へ出たら左から入れ直す) -----
  const parts = Array.from({length:NP},()=>({x:Math.random()*(NX-3)+1,y:Math.random()*(NY-3)+1}));
  function vel(x,y){   // 格子点の流速から、間の値を線形補間する
    const i = x|0, j = y|0, a = x-i, b = y-j, k = j*NX+i;
    const at = F=>(F[k]*(1-a)+F[k+1]*a)*(1-b)+(F[k+NX]*(1-a)+F[k+NX+1]*a)*b;
    return [at(ux),at(uy)];
  }
  const inside = p=>p.x>=1 && p.x<NX-2 && p.y>=1 && p.y<NY-2 && (p.x-CX)**2+(p.y-CY)**2>D*D/4;
  function moveParts(){
    for(const p of parts){
      if(inside(p)){ const [u1,v1] = vel(p.x,p.y), m = {x:p.x+u1*SUB/2,y:p.y+v1*SUB/2}, [u,v] = inside(m) ? vel(m.x,m.y) : [u1,v1]; p.x += u*SUB; p.y += v*SUB; }
      if(!inside(p)){ p.x = 1+Math.random()*U*SUB; p.y = Math.random()*(NY-3)+1; }
    }
  }
  function drawParts(){
    g.fillStyle = C.main; g.beginPath();
    for(const p of parts){ g.moveTo(X(p.x)+4.5,Y(p.y)); g.arc(X(p.x),Y(p.y),4.5,0,7); }
    g.fill();
  }
  function drawCylinder(){ g.fillStyle = C.main; g.beginPath(); g.arc(X(CX),Y(CY),D/2*K,0,7); g.fill(); }

  // ----- 操作 -----
  const upd = ()=>{ el('re-out').textContent = re.value; };
  re.oninput = ()=>{ sim.setRe(+re.value); upd(); };      // 今の流れから続けて計算する
  box.querySelectorAll('[data-t]').forEach(b=>{ show[b.dataset.t] = b.classList.contains('on');
    b.onclick = ()=>{ b.classList.toggle('on',show[b.dataset.t] = !show[b.dataset.t]); b.blur(); }; });
  el('reset').onclick = ()=>{ sim.reset(); cd = null; el('reset').blur(); };
  el('play').onclick = ()=>{ running = !running; el('play').textContent = running ? '一時停止' : '再開'; el('play').blur(); };

  upd();
  TPL.whilePresent(box.closest('section'), ()=>{
    if(running){
      for(let k=0;k<SUB;k++) sim.step();
      if(!isFinite(sim.cd)) sim.reset();                                   // 万一発散したら最初から
      if(sim.time>5*D/U) cd = cd===null ? sim.cd : cd+(sim.cd-cd)*.03;     // 抗力は細かく揺れるので、ならして表示する
      moveParts();
    }
    drawW(); if(show.particles) drawParts(); drawCylinder();
    const st = sim.strouhal();
    el('st').textContent = st===null ? '―' : st.toFixed(3);
    el('cd').textContent = cd===null ? '―' : cd.toFixed(2);
  });
});
