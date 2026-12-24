// =====================================================================
// demo-flow.js: 自然対流の表示(計算は flow-solver.js)
//   背景の色 = 温度、線 = 等温線、動く点 = 流れに乗る粒子
//   HTML: <div class="vw glass" data-demo="flow"> の中を data-role で探す
//     flow(canvas)/ ra(スライダー。値は log10 Ra)/ ra-out / nu / speed / play / reset
//     data-t="particles|lines" は表示の ON / OFF
//   CSS : css/demos.css の .flow
// =====================================================================
document.querySelectorAll('[data-demo=flow]').forEach(box=>{
  const el = role=>box.querySelector(`[data-role=${role}]`);
  const cv = el('flow'), g = cv.getContext('2d'), ra = el('ra');

  // ----- 設定 -----
  const SUB = 10;                       // 1 フレームあたりの計算ステップ数(重いときは減らす)
  const STEADY = .05;                   // 温度と渦度の変化がこれより遅くなったら定常とみなし、計算を止める
  const NP = 240;                       // 粒子の数
  const X0 = 270, Y0 = 64, S = 940;     // 容器を描く位置と大きさ(canvas は CSS の 2 倍の解像度)

  const sim = createFlow({Ra:10**ra.value}), N = sim.N, M = N+1;
  const show = {}; let running = true;

  // ----- 色(低温 = 濃色、中間 = 背景色、高温 = 差し色) -----
  const C = {}; let lut;
  const rgb = hex=>{ const h = hex.replace('#',''); return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)); };
  const mix = (a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
  function setColors(){
    Object.assign(C,TPL.colors(box));
    const mid = rgb(C.bg), cold = mix(rgb(C.main),mid,.45), hot = rgb(C.accent);   // demos.css の .flow .bar と合わせる
    lut = Array.from({length:256},(_,i)=>{ const t = i/255; return t<.5 ? mix(cold,mid,t*2) : mix(mid,hot,t*2-1); });
  }
  setColors(); TPL.onTheme(setColors);

  // ----- 温度の色塗り(格子点 1 つを 1 画素にした小さい画像を拡大する) -----
  const img = document.createElement('canvas'); img.width = img.height = M;
  const ig = img.getContext('2d'), px = ig.createImageData(M,M);
  function drawT(){
    const T = sim.T;
    for(let j=0;j<M;j++) for(let i=0;i<M;i++){
      const c = lut[Math.max(0,Math.min(255,Math.round(T[j*M+i]*255)))], q = 4*((N-j)*M+i);
      px.data[q] = c[0]; px.data[q+1] = c[1]; px.data[q+2] = c[2]; px.data[q+3] = 255;
    }
    ig.putImageData(px,0,0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(img,.5,.5,N,N,X0,Y0,S,S);
  }

  // ----- 等温線(格子を三角形に分け、辺の上で温度が c になる点を結ぶ) -----
  function drawLines(){
    const T = sim.T, d = S/N, X = i=>X0+i*d, Y = j=>Y0+S-j*d;
    g.strokeStyle = TPL.alpha(C.main,.38); g.lineWidth = 2; g.beginPath();
    for(let j=0;j<N;j++) for(let i=0;i<N;i++){
      const P = [[i,j,T[j*M+i]],[i+1,j,T[j*M+i+1]],[i+1,j+1,T[(j+1)*M+i+1]],[i,j+1,T[(j+1)*M+i]]];
      for(const t of [[P[0],P[1],P[2]],[P[0],P[2],P[3]]]){
        const lo = Math.min(t[0][2],t[1][2],t[2][2]), hi = Math.max(t[0][2],t[1][2],t[2][2]);
        for(let n=Math.ceil(lo*10);n<hi*10;n++){
          if(n<1 || n>9) continue;
          const c = n/10; let on = false;
          for(let e=0;e<3;e++){ const a = t[e], b = t[(e+1)%3]; if((a[2]<c)===(b[2]<c)) continue;
            const s = (c-a[2])/(b[2]-a[2]), x = X(a[0]+s*(b[0]-a[0])), y = Y(a[1]+s*(b[1]-a[1]));
            on ? g.lineTo(x,y) : g.moveTo(x,y); on = true; }
        }
      }
    }
    g.stroke();
  }

  // ----- 粒子(速さは最大流速で割って見やすくしてある。Ra による速さの違いはパネルの数値で見る) -----
  const parts = Array.from({length:NP},()=>({x:Math.random(),y:Math.random()}));
  function vel(x,y){   // 格子点の流速から、間の値を線形補間する
    const fx = Math.min(N-1e-6,x*N), fy = Math.min(N-1e-6,y*N), i = fx|0, j = fy|0, a = fx-i, b = fy-j, k = j*M+i;
    const at = F=>(F[k]*(1-a)+F[k+1]*a)*(1-b)+(F[k+M]*(1-a)+F[k+M+1]*a)*b;
    return [at(sim.u),at(sim.v)];
  }
  function moveParts(){
    const c = .007/Math.max(1,sim.maxSpeed()), clamp = z=>Math.max(.004,Math.min(.996,z));
    for(const p of parts){
      const [u1,v1] = vel(p.x,p.y), [u2,v2] = vel(clamp(p.x+c*u1/2),clamp(p.y+c*v1/2));
      p.x = clamp(p.x+c*u2); p.y = clamp(p.y+c*v2);
    }
  }
  function drawParts(){
    const X = x=>X0+x*S, Y = y=>Y0+S-y*S;
    g.fillStyle = C.main; g.beginPath();
    for(const p of parts){ g.moveTo(X(p.x)+4.5,Y(p.y)); g.arc(X(p.x),Y(p.y),4.5,0,7); }
    g.fill();
  }

  // ----- 容器の枠と、壁の条件 -----
  function drawFrame(){
    g.strokeStyle = C.main; g.lineWidth = 3; g.strokeRect(X0,Y0,S,S);
    g.fillStyle = C.accent; g.fillRect(X0-14,Y0,14,S);
    g.fillStyle = `rgb(${lut[0].map(Math.round)})`; g.fillRect(X0+S,Y0,14,S);
    g.fillStyle = C.main; g.font = `500 34px ${TPL.css('--font')}`; g.textBaseline = 'middle';
    g.textAlign = 'right'; g.fillText('加熱',X0-34,Y0+S/2-24); g.fillText('T = 1',X0-34,Y0+S/2+24);
    g.textAlign = 'left'; g.fillText('冷却',X0+S+34,Y0+S/2-24); g.fillText('T = 0',X0+S+34,Y0+S/2+24);
    g.textAlign = 'center'; g.font = `500 30px ${TPL.css('--font')}`;
    g.fillText('断熱',X0+S/2,Y0-28); g.fillText('断熱',X0+S/2,Y0+S+30);
  }

  // ----- 操作 -----
  const steady = ()=>sim.change<STEADY;
  function setRa(){
    const e = +ra.value; sim.Ra = 10**e; sim.change = Infinity;   // 今の流れから続けて計算する
    el('ra-out').innerHTML = `10<sup>${e}</sup>`;
  }
  ra.oninput = setRa;
  box.querySelectorAll('[data-t]').forEach(b=>{ show[b.dataset.t] = b.classList.contains('on');
    b.onclick = ()=>{ b.classList.toggle('on',show[b.dataset.t] = !show[b.dataset.t]); b.blur(); }; });
  el('reset').onclick = ()=>{ sim.reset(); el('reset').blur(); };
  el('play').onclick = ()=>{ running = !running; el('play').textContent = running ? '一時停止' : '再開'; el('play').blur(); };

  setRa();
  TPL.whilePresent(box.closest('section'), ()=>{
    if(running){ for(let k=0;k<SUB && !steady();k++) sim.step(); moveParts(); }
    g.clearRect(0,0,cv.width,cv.height);
    drawT(); if(show.lines) drawLines(); if(show.particles) drawParts(); drawFrame();
    el('nu').textContent = sim.nusselt().toFixed(2);
    el('speed').textContent = sim.maxSpeed().toFixed(1);
  });
});
