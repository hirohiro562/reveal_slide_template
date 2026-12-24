// =====================================================================
// flow-solver.js: 正方形容器の自然対流を解く(2 次元、渦度・流れ関数法、差分法)
//   左の壁を加熱(T=1)、右の壁を冷却(T=0)、上下の壁は断熱、壁では流速 0。
//   長さを容器の幅 L、時間を L²/α、温度を左右の温度差で割った無次元の式を使う:
//     温度   ∂T/∂t + u·∇T = ∇²T
//     渦度   ∂ω/∂t + u·∇ω = Pr ∇²ω + Ra Pr ∂T/∂x     (右端が浮力。ブシネスク近似)
//     流れ関数 ∇²ψ = -ω,  u = ∂ψ/∂y,  v = -∂ψ/∂x
//   Ra: レイリー数(浮力の強さ)、Pr: プラントル数(空気は 0.71)
//   使い方: const f = createFlow({Ra:1e5}); f.step(); f.T, f.u, f.v, f.nusselt()
//   配列の並び: T[j*(N+1)+i]。i は x 方向、j は y 方向(上向き)
// =====================================================================
function createFlow({N = 64, Ra = 1e5, Pr = 0.71} = {}){
  const M = N+1, h = 1/N, dt = 0.2*h*h;   // dt は拡散と対流の両方で発散しない大きさ
  const SOR = 2/(1+Math.sin(Math.PI*h)), ITER = 4;   // ψ は前の時刻の値から直すので、反復は少なくてよい
  const make = ()=>new Float64Array(M*M);
  let T = make(), W = make(), Tn = make(), Wn = make();
  const psi = make(), u = make(), v = make();

  const f = {
    N, dt, Pr, Ra, time:0,
    change:Infinity,        // 温度と渦度の変化の速さの最大値(小さければ定常)
    get T(){ return T; }, psi, u, v,

    reset(){
      T.fill(.5); W.fill(0); psi.fill(0); u.fill(0); v.fill(0);
      for(let j=0;j<M;j++){ T[j*M] = 1; T[j*M+N] = 0; }
      f.time = 0; f.change = Infinity;
    },

    step(){
      // (1) 温度と渦度を dt だけ進める(陽解法、中心差分)
      const a = 1/(2*h), b = 1/(h*h), buoy = f.Ra*Pr*a, ws = 1/(f.Ra*Pr); let ch = 0;   // ws: 渦度の変化を温度と比べられる大きさにする
      for(let j=1;j<N;j++) for(let i=1;i<N;i++){
        const k = j*M+i, U = u[k]*a, V = v[k]*a;
        const dT = -U*(T[k+1]-T[k-1]) - V*(T[k+M]-T[k-M]) + b*(T[k+1]+T[k-1]+T[k+M]+T[k-M]-4*T[k]);
        const dW = -U*(W[k+1]-W[k-1]) - V*(W[k+M]-W[k-M]) + Pr*b*(W[k+1]+W[k-1]+W[k+M]+W[k-M]-4*W[k]) + buoy*(T[k+1]-T[k-1]);
        Tn[k] = T[k]+dt*dT; Wn[k] = W[k]+dt*dW;
        ch = Math.max(ch,Math.abs(dT),Math.abs(dW)*ws);   // Ra を変えた直後は渦度だけが変わるので、両方を見る
      }
      // (2) 温度の境界条件: 左右は温度一定、上下は断熱(∂T/∂y = 0)
      for(let j=0;j<M;j++){ Tn[j*M] = 1; Tn[j*M+N] = 0; }
      for(let i=1;i<N;i++){ Tn[i] = (4*Tn[M+i]-Tn[2*M+i])/3; Tn[N*M+i] = (4*Tn[(N-1)*M+i]-Tn[(N-2)*M+i])/3; }
      [T,Tn] = [Tn,T]; [W,Wn] = [Wn,W];
      // (3) 渦度から流れ関数を求める(SOR 法)
      for(let n=0;n<ITER;n++) for(let j=1;j<N;j++) for(let i=1;i<N;i++){
        const k = j*M+i;
        psi[k] += SOR*((psi[k+1]+psi[k-1]+psi[k+M]+psi[k-M]+h*h*W[k])/4-psi[k]);
      }
      // (4) 流速と、壁の渦度(壁で流速 0 になる条件。Thom の式)
      for(let j=1;j<N;j++) for(let i=1;i<N;i++){ const k = j*M+i; u[k] = (psi[k+M]-psi[k-M])*a; v[k] = -(psi[k+1]-psi[k-1])*a; }
      for(let q=1;q<N;q++){
        W[q] = -2*b*psi[M+q]; W[N*M+q] = -2*b*psi[(N-1)*M+q];
        W[q*M] = -2*b*psi[q*M+1]; W[q*M+N] = -2*b*psi[q*M+N-1];
      }
      f.time += dt; f.change = ch;
    },

    // 平均ヌッセルト数: 加熱壁から入る熱が、熱伝導だけの場合の何倍か
    nusselt(){
      let s = 0;
      for(let j=0;j<M;j++){ const k = j*M; s += (j===0||j===N ? .5 : 1)*(3*T[k]-4*T[k+1]+T[k+2])/(2*h); }
      return s*h;
    },
    maxSpeed(){ let m = 0; for(let k=0;k<u.length;k++) m = Math.max(m,Math.hypot(u[k],v[k])); return m; },
  };
  f.reset();
  return f;
}
