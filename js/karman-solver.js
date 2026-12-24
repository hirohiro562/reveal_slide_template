// =====================================================================
// karman-solver.js: 円柱を過ぎる流れを解く(2 次元、格子ボルツマン法 D2Q9、TRT 衝突モデル)
//   格子ボルツマン法: 各格子点に「9 方向へ動く流体の量」F[0〜8] を置き、
//     衝突(局所の平衡状態へ近づける)と並進(となりの格子点へ移す)をくり返す。
//     密度と流速は F の合計から求まり、ナビエ・ストークス方程式の解になる。
//   単位は格子単位(格子の間隔 = 1、1 ステップの時間 = 1)
//   Re = U D / ν(U: 一様流の速さ、D: 円柱の直径、ν: 動粘度)
//   境界: 左・上・下は一様流、右は流出、円柱の表面は流速 0(跳ね返し)
//   使い方: const s = createKarman({Re:100}); s.step(); s.ux, s.uy, s.cd, s.strouhal()
//   配列の並び: ux[y*NX+x]。y は上向き
// =====================================================================
function createKarman({NX = 360, NY = 120, D = 14, CX = 80, U = 0.1, Re = 100} = {}){
  const n = NX*NY, CY = NY/2-.5;
  const LAMBDA = .02;   // TRT の調整値。大きくすると、Re が大きいときに流入側の境界から発散する(Re = 200 まで確認)
  //           静止  右  上  左  下 右上 左上 左下 右下
  const EX = [0,1,0,-1,0,1,-1,-1,1], EY = [0,0,1,0,-1,1,1,-1,-1], OPP = [0,3,4,1,2,7,8,5,6];
  const WT = [4/9,1/9,1/9,1/9,1/9,1/36,1/36,1/36,1/36], OFF = EX.map((e,i)=>e+EY[i]*NX);
  const make = ()=>Array.from({length:9},()=>new Float32Array(n));
  let F = make(), G = make();
  const ux = new Float32Array(n), uy = new Float32Array(n);

  // 円柱の中の点(solid)と、円柱のとなりの点(near)
  const solid = new Uint8Array(n), near = new Uint8Array(n);
  for(let y=0;y<NY;y++) for(let x=0;x<NX;x++) if((x-CX)**2+(y-CY)**2 < D*D/4) solid[y*NX+x] = 1;
  for(let y=1;y<NY-1;y++) for(let x=1;x<NX-1;x++){ const k = y*NX+x; if(!solid[k] && OFF.some(o=>solid[k+o])) near[k] = 1; }

  const eq = (i,r,u,v)=>{ const c = 3*(EX[i]*u+EY[i]*v); return WT[i]*r*(1+c+.5*c*c-1.5*(u*u+v*v)); };
  const FREE = EX.map((_,i)=>eq(i,1,U,0));   // 一様流の平衡状態
  const f = new Float64Array(9);

  let ups = [], prevCl = 0;                  // 揚力が負から正に変わった時刻(渦の周期を測る)
  let hi = 0, lo = 0, amp = 0;               // 1 周期の揚力の最大・最小と、その振れ幅

  // 円柱の後ろに小さな上向きの流れを加える(上下対称を崩して、渦が早く出るようにする)
  let last = 0;
  function disturb(){
    if(s.time>0 && s.time-last<10*D/U) return;   // スライダーを動かす間に何度も加えない
    last = s.time;
    for(let k=0;k<n;k++){
      if(solid[k]) continue;
      const v = .3*U*Math.exp(-((k%NX-CX-2*D)**2+(((k/NX)|0)-CY)**2)/(D*D));
      if(v>1e-6) for(let i=0;i<9;i++) F[i][k] += eq(i,1,ux[k],uy[k]+v)-eq(i,1,ux[k],uy[k]);
    }
  }

  const s = {
    NX, NY, D, CX, CY, U, Re, ux, uy, solid, time:0, cd:0, cl:0,

    reset(){
      for(let k=0;k<n;k++){
        ux[k] = solid[k] ? 0 : U; uy[k] = 0;
        for(let i=0;i<9;i++) F[i][k] = eq(i,1,ux[k],0);
      }
      disturb();
      s.time = 0; s.cd = s.cl = 0; ups = []; prevCl = hi = lo = amp = 0;
    },
    setRe(re){ s.Re = re; if(s.strouhal()===null) disturb(); ups = []; hi = lo = amp = 0; },

    step(){
      // TRT: 緩和の速さを 2 つ使う。wp が粘性を決め、wm は安定性と壁の位置の精度を決める
      const nu = U*D/s.Re, wp = 1/(3*nu+.5), wm = 1/(LAMBDA/(3*nu)+.5);
      const [F0,F1,F2,F3,F4,F5,F6,F7,F8] = F, [G0,G1,G2,G3,G4,G5,G6,G7,G8] = G;
      let fx = 0, fy = 0;
      for(let y=1;y<NY-1;y++) for(let x=1,k=y*NX+1;x<NX-1;x++,k++){
        if(solid[k]) continue;
        // (1) 並進: となりの点から流れ込む量を集める
        let f0 = F0[k], f1 = F1[k-1], f2 = F2[k-NX], f3 = F3[k+1], f4 = F4[k+NX], f5 = F5[k-1-NX], f6 = F6[k+1-NX], f7 = F7[k+1+NX], f8 = F8[k-1+NX];
        if(near[k]){   // 円柱の中から来る分は、自分が出した量の跳ね返りに置き換える。その反動が円柱への力
          f[1]=f1; f[2]=f2; f[3]=f3; f[4]=f4; f[5]=f5; f[6]=f6; f[7]=f7; f[8]=f8;
          for(let i=1;i<9;i++) if(solid[k-OFF[i]]){ const o = OPP[i], q = F[o][k]; f[i] = q; fx += 2*q*EX[o]; fy += 2*q*EY[o]; }
          f1=f[1]; f2=f[2]; f3=f[3]; f4=f[4]; f5=f[5]; f6=f[6]; f7=f[7]; f8=f[8];
        }
        // (2) 密度と流速
        const r = f0+f1+f2+f3+f4+f5+f6+f7+f8, u = (f1+f5+f8-f3-f6-f7)/r, v = (f2+f5+f6-f4-f7-f8)/r;
        ux[k] = u; uy[k] = v;
        // (3) 衝突: 向かい合う方向の組ごとに、和(p)と差(m)を平衡値へ近づける
        const c = 1-1.5*(u*u+v*v), a = r/9, b = r/36, d1 = u+v, d2 = v-u;
        let p, m;
        G0[k] = f0-wp*(f0-4*a*c);
        p = wp*(.5*(f1+f3)-a*(c+4.5*u*u));   m = wm*(.5*(f1-f3)-3*a*u);  G1[k] = f1-p-m; G3[k] = f3-p+m;
        p = wp*(.5*(f2+f4)-a*(c+4.5*v*v));   m = wm*(.5*(f2-f4)-3*a*v);  G2[k] = f2-p-m; G4[k] = f4-p+m;
        p = wp*(.5*(f5+f7)-b*(c+4.5*d1*d1)); m = wm*(.5*(f5-f7)-3*b*d1); G5[k] = f5-p-m; G7[k] = f7-p+m;
        p = wp*(.5*(f6+f8)-b*(c+4.5*d2*d2)); m = wm*(.5*(f6-f8)-3*b*d2); G6[k] = f6-p-m; G8[k] = f8-p+m;
      }
      // (4) 外側の境界: 上・下・左は一様流、右はひとつ手前の値を写す
      for(let i=0;i<9;i++){
        const g = G[i], e = FREE[i];
        for(let x=0;x<NX;x++) g[x] = g[(NY-1)*NX+x] = e;
        for(let y=1;y<NY-1;y++){ g[y*NX] = e; g[y*NX+NX-1] = g[y*NX+NX-2]; }
      }
      for(let y=1;y<NY-1;y++){ const k = y*NX+NX-1; ux[k] = ux[k-1]; uy[k] = uy[k-1]; }
      [F,G] = [G,F]; s.time++;
      // (5) 抗力係数・揚力係数と、揚力の符号が変わる時刻
      const q = .5*U*U*D; s.cd = fx/q; s.cl = fy/q;
      hi = Math.max(hi,s.cl); lo = Math.min(lo,s.cl);
      if(prevCl<0 && s.cl>=0){ ups.push(s.time-s.cl/(s.cl-prevCl)); if(ups.length>4) ups.shift(); amp = hi-lo; hi = lo = 0; }
      prevCl = s.cl;
    },

    // ストローハル数 St = (渦の周波数) D / U。渦が出ていないときは null
    strouhal(){
      if(ups.length<4 || amp<.02 || s.time-ups[3]>12*D/U) return null;
      const T = [1,2,3].map(i=>ups[i]-ups[i-1]);                   // 直近の 3 周期
      if(Math.max(...T)>1.05*Math.min(...T) || T[0]<2*D/U) return null;   // 周期がそろうまでは出さない(短すぎるのは開始直後の揺れ)
      return 3/(ups[3]-ups[0])*D/U;
    },
  };
  s.reset();
  return s;
}
