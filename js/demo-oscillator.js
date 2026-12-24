// =====================================================================
// demo-oscillator.js: 非線形振動子 x'' = -x - β x^3 のシミュレーター(速度ベルレ法)
//   左: x(t) の時間発展(右へ流れる窓)、右: 位相平面 (x, v) の軌跡
//   HTML: <div class="content sim"> の中の #cvT #cvP #sb #sx #ob #ox #bplay #breset #bclr
//   CSS : css/demos.css の .sim
// =====================================================================
(function(){
  const cT = document.getElementById('cvT'); if(!cT) return;   // このスライドが無ければ何もしない
  const cP = document.getElementById('cvP'), gT = cT.getContext('2d'), gP = cP.getContext('2d');
  const sec = cT.closest('section'), sb = document.getElementById('sb'), sx = document.getElementById('sx');
  const C = TPL.colors(), A = a=>TPL.alpha(C.main,a);
  TPL.onTheme(()=>Object.assign(C,TPL.colors()));   // ダークモード切り替えで色を読み直す(毎フレーム描くのでこれだけでよい)

  // ----- 計算の設定 -----
  const DT = 0.01;      // 時間刻み
  const SUB = 3;        // 1 フレームあたりのステップ数(大きいほど速く進む)
  const WIN = 30;       // 左のグラフに表示する時間幅
  const MAXP = 6000;    // 軌跡として残す点の数
  let beta = +sb.value, x0 = +sx.value, x, v, t, hist, running = true;

  const acc = x=>-x-beta*x*x*x;
  const energy = ()=>0.5*v*v+0.5*x*x+0.25*beta*x*x*x*x;
  function reset(){ x = x0; v = 0; t = 0; hist = [[0,x,v]]; }
  function step(){
    let a = acc(x); v += 0.5*DT*a; x += DT*v; a = acc(x); v += 0.5*DT*a; t += DT;
    if(!isFinite(x) || Math.abs(x)>50){ x = Math.sign(x||1)*50; v = 0; }
    hist.push([t,x,v]); if(hist.length>MAXP) hist.shift();
  }

  // ----- 描画(canvas は CSS の 2 倍の解像度) -----
  const FONT = `400 36px ${TPL.css('--font')}`;
  function frame(g,W,H){ g.clearRect(0,0,W,H); g.font = FONT; g.fillStyle = C.main; g.textBaseline = 'alphabetic'; }
  function dot(g,px,py){ g.fillStyle = C.accent; g.strokeStyle = C.main; g.lineWidth = 3; g.beginPath(); g.arc(px,py,11,0,7); g.fill(); g.stroke(); }

  function drawT(){
    const W = cT.width, H = cT.height, L = 80, R = 24, Tp = 70, B = 76, w = W-L-R, h = H-Tp-B, YM = 2;
    frame(gT,W,H);
    const t0 = Math.max(WIN,t)-WIN, X = tt=>L+(tt-t0)/WIN*w;
    const Y = xx=>Tp+h/2-Math.max(-YM*1.15,Math.min(YM*1.15,xx))/YM*h/2/1.15;
    gT.strokeStyle = A(.15); gT.lineWidth = 2; gT.beginPath();
    [-2,-1,0,1,2].forEach(k=>{ gT.moveTo(L,Y(k)); gT.lineTo(W-R,Y(k)); }); gT.stroke();
    gT.strokeStyle = A(.5); gT.beginPath(); gT.moveTo(L,Y(0)); gT.lineTo(W-R,Y(0)); gT.stroke();
    gT.textAlign = 'right'; [-2,0,2].forEach(k=>gT.fillText(k,L-10,Y(k)+9));
    gT.textAlign = 'left'; gT.fillText('x(t)',L,44); gT.textAlign = 'right'; gT.fillText(`t = ${t.toFixed(1)}`,W-R,44);
    gT.textAlign = 'center'; gT.fillText('時間 t',L+w/2,H-16);
    gT.strokeStyle = C.main; gT.lineWidth = 4; gT.lineJoin = 'round'; gT.beginPath(); let on = false;
    for(const p of hist){ if(p[0]<t0) continue; const px = X(p[0]), py = Y(p[1]); on ? gT.lineTo(px,py) : gT.moveTo(px,py); on = true; }
    gT.stroke();
    const e = hist[hist.length-1]; dot(gT,X(e[0]),Y(e[1]));
  }
  function drawP(){
    const W = cP.width, H = cP.height, cx = W/2, cy = (H+60)/2, S = Math.min(W/2-70,(H-80)/2-10)/2.2;   // 軸 ±2.2
    frame(gP,W,H);
    gP.strokeStyle = A(.4); gP.lineWidth = 2; gP.beginPath(); gP.moveTo(30,cy); gP.lineTo(W-30,cy); gP.moveTo(cx,64); gP.lineTo(cx,H-16); gP.stroke();
    gP.textAlign = 'left'; gP.fillText('位相平面 (x, v)',24,44); gP.textAlign = 'right'; gP.fillText(`E = ${energy().toFixed(3)}`,W-24,44);
    gP.textAlign = 'left'; gP.fillText('x',W-50,cy-12); gP.fillText('v',cx+14,100);
    gP.save(); gP.beginPath(); gP.rect(20,60,W-40,H-70); gP.clip();
    gP.strokeStyle = C.main; gP.lineWidth = 3.5; gP.lineJoin = 'round'; gP.beginPath();
    hist.forEach((p,i)=>{ const px = cx+p[1]*S, py = cy-p[2]*S; i ? gP.lineTo(px,py) : gP.moveTo(px,py); }); gP.stroke();
    const e = hist[hist.length-1]; dot(gP,cx+e[1]*S,cy-e[2]*S);
    gP.restore();
  }

  // ----- 操作 -----
  const upd = ()=>{ document.getElementById('ob').textContent = beta.toFixed(2); document.getElementById('ox').textContent = x0.toFixed(2); };
  sb.oninput = ()=>{ beta = +sb.value; upd(); };            // β は実行中でも変えられる
  sx.oninput = ()=>{ x0 = +sx.value; upd(); reset(); };     // 初期変位を変えたら最初から
  document.getElementById('breset').onclick = e=>{ reset(); e.currentTarget.blur(); };
  document.getElementById('bclr').onclick = e=>{ hist = [hist[hist.length-1]]; e.currentTarget.blur(); };
  const bp = document.getElementById('bplay');
  bp.onclick = ()=>{ running = !running; bp.textContent = running ? '⏸ 一時停止' : '▶ 再開'; bp.blur(); };

  upd(); reset();
  TPL.whilePresent(sec, entered=>{
    if(entered) reset();                                     // スライドに来るたびに最初から
    if(running) for(let k=0;k<SUB;k++) step();
    drawT(); drawP();
  });
})();
