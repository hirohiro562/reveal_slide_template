// =====================================================================
// fem-solver.js: 片持ち梁の有限要素解析(ブラウザ版。FEM/beam.py と同じ定式化)
//   解析データ(js/fem-data.js)が無いときに view-fem.js が使う
//   要素: 8 節点六面体 + 非適合モード(Wilson–Taylor)。曲げで硬くなりすぎる「せん断ロッキング」を防ぐ
//   解法: 剛性行列を帯行列で組み立て、Cholesky 分解で解く(数十ミリ秒)
// =====================================================================
function femSolve(cfg){
  const {L,B,HB,E,NU,P,NX,NY,NZ} = cfg;
    const a = L/NX/2, b = B/NY/2, c = HB/NZ/2, hs = [a,b,c];   // 要素の半分の寸法(全要素が同じ直方体)
    const lam = E*NU/((1+NU)*(1-2*NU)), mu = E/(2*(1+NU));
    const D = [[lam+2*mu,lam,lam,0,0,0],[lam,lam+2*mu,lam,0,0,0],[lam,lam,lam+2*mu,0,0,0],[0,0,0,mu,0,0],[0,0,0,0,mu,0],[0,0,0,0,0,mu]];
    const CN = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];   // 要素の 8 節点(自然座標)
    const zeros = (n,m)=>[...Array(n)].map(()=>new Float64Array(m));

    // ひずみ-変位行列 B(自然座標 x=[ξ,η,ζ])。Bc: 節点変位 24 個分、Bi: 非適合モード 9 個分
    function bmat(x){
      const Bc = zeros(6,24), Bi = zeros(6,9);
      const put = (M,col,g)=>{   // 行: εx, εy, εz, γxy, γyz, γzx
        M[0][col] = g[0]; M[1][col+1] = g[1]; M[2][col+2] = g[2];
        M[3][col] = g[1]; M[3][col+1] = g[0]; M[4][col+1] = g[2]; M[4][col+2] = g[1]; M[5][col] = g[2]; M[5][col+2] = g[0];
      };
      CN.forEach((n,i)=>{
        const f = [1+n[0]*x[0],1+n[1]*x[1],1+n[2]*x[2]];
        put(Bc,3*i,[n[0]*f[1]*f[2]/(8*a), f[0]*n[1]*f[2]/(8*b), f[0]*f[1]*n[2]/(8*c)]);
      });
      for(let m=0;m<3;m++){ const g = [0,0,0]; g[m] = -2*x[m]/hs[m]; put(Bi,3*m,g); }   // 1-ξ², 1-η², 1-ζ² の微分
      return [Bc,Bi];
    }
    // K += Bpᵀ D Bq × detJ(2×2×2 ガウス積分、重み 1)
    const detJ = a*b*c;
    function acc(K,Bp,Bq){
      const np = Bp[0].length, nq = Bq[0].length;
      const DB = D.map(row=>{ const r = new Float64Array(nq); for(let s=0;s<6;s++) if(row[s]) for(let j=0;j<nq;j++) r[j] += row[s]*Bq[s][j]; return r; });
      for(let i=0;i<np;i++) for(let r=0;r<6;r++){ const v = Bp[r][i]; if(v) for(let j=0;j<nq;j++) K[i][j] += detJ*v*DB[r][j]; }
    }
    // 連立方程式 A X = Bm(小さい密行列用。ガウスの消去法)
    function gauss(A,Bm){
      const n = A.length, m = Bm[0].length, M = A.map((r,i)=>[...r,...Bm[i]]);
      for(let k=0;k<n;k++){ for(let i=0;i<n;i++){ if(i===k) continue; const t = M[i][k]/M[k][k]; for(let j=k;j<n+m;j++) M[i][j] -= t*M[k][j]; } }
      return M.map((r,i)=>r.slice(n).map(v=>v/M[i][i]));
    }

    // ----- 要素剛性(全要素で共通なので 1 回だけ作る)。非適合モードは静的縮約で消す -----
    const Kcc = zeros(24,24), Kci = zeros(24,9), Kii = zeros(9,9), g3 = 1/Math.sqrt(3);
    CN.forEach(n=>{ const [Bc,Bi] = bmat(n.map(s=>s*g3)); acc(Kcc,Bc,Bc); acc(Kci,Bc,Bi); acc(Kii,Bi,Bi); });
    const R = gauss(Kii.map(r=>[...r]), [...Array(9)].map((_,m)=>Kci.map(r=>r[m])));   // R = Kii⁻¹ Kic(9×24)
    const Ke = Kcc.map((row,i)=>row.map((v,j)=>{ let s = v; for(let m=0;m<9;m++) s -= Kci[i][m]*R[m][j]; return s; }));

    // ----- 全体剛性(帯行列。上三角だけを持つ)-----
    const nid = (i,j,k)=>(i*(NY+1)+j)*(NZ+1)+k;
    const nn = (NX+1)*(NY+1)*(NZ+1), nd = 3*nn, nfix = 3*(NY+1)*(NZ+1);   // x=0 の節点が先頭に並ぶ
    const bw = 3*nid(1,1,1)+2, S = bw+1, at = (i,j)=>i*S+j-i;
    const K = new Float64Array(nd*S), f = new Float64Array(nd);
    const edofs = (i,j,k)=>CN.flatMap(n=>{ const id = nid(i+(n[0]>0),j+(n[1]>0),k+(n[2]>0)); return [3*id,3*id+1,3*id+2]; });
    for(let i=0;i<NX;i++) for(let j=0;j<NY;j++) for(let k=0;k<NZ;k++){
      const g = edofs(i,j,k);
      for(let p=0;p<24;p++) for(let q=0;q<24;q++) if(g[p]<=g[q] && g[p]>=nfix) K[at(g[p],g[q])] += Ke[p][q];
    }
    for(let d=0;d<nfix;d++) K[at(d,d)] = 1;   // 根元(x=0)を完全固定
    // 先端面に荷重を配る(面の節点の受け持ち面積に比例)
    let ws = 0; const wt = (j,k)=>(j>0&&j<NY?1:.5)*(k>0&&k<NZ?1:.5);
    for(let j=0;j<=NY;j++) for(let k=0;k<=NZ;k++) ws += wt(j,k);
    for(let j=0;j<=NY;j++) for(let k=0;k<=NZ;k++) f[3*nid(NX,j,k)+2] = -P*wt(j,k)/ws;

    // ----- 帯 Cholesky 分解 K = Uᵀ U → 前進・後退代入 -----
    for(let i=0;i<nd;i++){
      const jm = Math.min(nd-1,i+bw);
      for(let j=i;j<=jm;j++){
        let s = K[at(i,j)];
        for(let k=Math.max(0,j-bw);k<i;k++) s -= K[at(k,i)]*K[at(k,j)];
        K[at(i,j)] = j===i ? Math.sqrt(s) : s/K[at(i,i)];
      }
    }
    const u = new Float64Array(nd);
    for(let i=0;i<nd;i++){ let s = f[i]; for(let k=Math.max(0,i-bw);k<i;k++) s -= K[at(k,i)]*u[k]; u[i] = s/K[at(i,i)]; }
    for(let i=nd-1;i>=0;i--){ let s = u[i]; for(let j=i+1;j<=Math.min(nd-1,i+bw);j++) s -= K[at(i,j)]*u[j]; u[i] = s/K[at(i,i)]; }

    // ----- 応力: 要素の各節点で求め、節点ごとに平均する -----
    const vm = new Float64Array(nn), sx = new Float64Array(nn), cnt = new Float64Array(nn), BC = CN.map(bmat);
    for(let i=0;i<NX;i++) for(let j=0;j<NY;j++) for(let k=0;k<NZ;k++){
      const g = edofs(i,j,k), ue = g.map(d=>u[d]);
      const al = R.map(r=>-r.reduce((s,v,q)=>s+v*ue[q],0));   // 非適合モードの振幅
      CN.forEach((n,ci)=>{
        const [Bc,Bi] = BC[ci], ep = Bc.map((r,ri)=>r.reduce((s,v,q)=>s+v*ue[q],0)+Bi[ri].reduce((s,v,m)=>s+v*al[m],0));
        const sg = D.map(r=>r.reduce((s,v,q)=>s+v*ep[q],0));
        const id = nid(i+(n[0]>0),j+(n[1]>0),k+(n[2]>0));
        vm[id] += Math.sqrt(.5*((sg[0]-sg[1])**2+(sg[1]-sg[2])**2+(sg[2]-sg[0])**2)+3*(sg[3]**2+sg[4]**2+sg[5]**2));
        sx[id] += sg[0]; cnt[id]++;
      });
    }
    for(let i=0;i<nn;i++){ vm[i] /= cnt[i]; sx[i] /= cnt[i]; }

    // ----- 結果のまとめ(はり理論と比べる)-----
    let tip = 0, sm = 0;
    for(let j=0;j<=NY;j++){ for(let k=0;k<=NZ;k++) tip += u[3*nid(NX,j,k)+2]/((NY+1)*(NZ+1)); sm += sx[nid(NX/2|0,j,NZ)]/(NY+1); }
    const I = B*HB**3/12;
    return {u, vm, nid, nn, ndof:nd-nfix, tip, sigMid:sm, vmMax:Math.max(...vm),
            tipTh:-P*L**3/(3*E*I), sigTh:P*(L-(NX/2|0)*L/NX)*(HB/2)/I};
  }
if(typeof module!=='undefined') module.exports = femSolve;   // node で検算するとき用
