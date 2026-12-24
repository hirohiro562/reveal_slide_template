// =====================================================================
// view-fem.js: 片持ち梁の有限要素解析の表示(共通部は viewer3d.js)
//   変形図(倍率付き)+ ミーゼス応力のコンター。はり理論との比較をパネルに出す
//   データ: js/fem-data.js(FEM/beam.py が生成)→ window.DATA.beam
//   HTML: <div class="vw" data-viewer="fem" data-src="beam" data-fallback>
//     data-fallback を付けると、データが無いときに js/fem-solver.js でブラウザ内で解く
//     data-role="cond" / "mesh-info" / "tip" / "sigma" / "scale" / "vmmax"(数値の表示先)
//   条件を変える: python FEM/beam.py --p 20000 などで解き直す(-h で一覧。単位は mm, N, MPa)
// =====================================================================
TPL3D.register('fem', ctx=>{
  const {scene, colors:C, state:st, el} = ctx;

  // ----- 解析結果 -----
  let data = ctx.data;
  if(!data){
    if(typeof femSolve!=='function') throw new Error('解析データが無く、js/fem-solver.js も読み込まれていません');
    const cfg = {L:1000,B:50,HB:100,E:206000,NU:0.3,P:10000,NX:30,NY:3,NZ:6};   // 長さ・幅・高さ、ヤング率・ポアソン比、先端荷重、分割数
    data = {cfg, ...femSolve(cfg)};
  }
  const R = data, {L,B,HB,E,NU,P,NX,NY,NZ} = R.cfg, U = 10/L;   // 表示は梁の長さが 10 になる縮尺
  const nid = (i,j,k)=>(i*(NY+1)+j)*(NZ+1)+k;   // 節点番号(FEM/beam.py と同じ並び)
  const nn = R.u.length/3;

  // ----- 節点の座標(変形倍率 s を掛けた変位を足す)-----
  const base = new Float32Array(3*nn);
  for(let i=0;i<=NX;i++) for(let j=0;j<=NY;j++) for(let k=0;k<=NZ;k++){
    const id = nid(i,j,k); base[3*id] = i*L/NX*U; base[3*id+1] = (j*B/NY-B/2)*U; base[3*id+2] = (k*HB/NZ-HB/2)*U;
  }
  const put = (arr,o,id,s)=>{ for(let d=0;d<3;d++) arr[o+d] = base[3*id+d]+s*R.u[3*id+d]*U; };

  // ----- 外側の 6 面だけを三角形とメッシュ線にする(面ごとに頂点を分け、角を鋭く見せる)-----
  const faces = [
    [NY,NZ,(p,q)=>nid(0,p,q)], [NY,NZ,(p,q)=>nid(NX,p,q)],
    [NX,NZ,(p,q)=>nid(p,0,q)], [NX,NZ,(p,q)=>nid(p,NY,q)],
    [NX,NY,(p,q)=>nid(p,q,0)], [NX,NY,(p,q)=>nid(p,q,NZ)],
  ];
  const vNode = [], tri = [], seg = [];
  faces.forEach(([P_,Q,fn])=>{
    const o = vNode.length, v = (p,q)=>o+p*(Q+1)+q;
    for(let p=0;p<=P_;p++) for(let q=0;q<=Q;q++){
      vNode.push(fn(p,q));
      if(p<P_) seg.push(fn(p,q),fn(p+1,q));
      if(q<Q) seg.push(fn(p,q),fn(p,q+1));
      if(p<P_ && q<Q) tri.push(v(p,q),v(p+1,q),v(p+1,q+1),v(p,q),v(p+1,q+1),v(p,q+1));
    }
  });

  // ----- コンターの色: 淡色 → 差し色 → 濃色(パネルのカラーバーと同じ)-----
  const cLo = new THREE.Color(C.main).lerp(new THREE.Color(C.bg),.88), cMd = new THREE.Color(C.accent), cHi = new THREE.Color(C.main), cc = new THREE.Color();
  const cmap = t=>t<.5 ? cc.copy(cLo).lerp(cMd,t*2) : cc.copy(cMd).lerp(cHi,(t-.5)*2);
  const sPos = new Float32Array(vNode.length*3), sCol = new Float32Array(vNode.length*3);
  const paint = ()=>vNode.forEach((id,n)=>{ cmap(R.vm[id]/R.vmMax); sCol[3*n] = cc.r; sCol[3*n+1] = cc.g; sCol[3*n+2] = cc.b; });
  paint();
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position',new THREE.BufferAttribute(sPos,3)); sg.setAttribute('color',new THREE.BufferAttribute(sCol,3)); sg.setIndex(tri);
  const surf = new THREE.Mesh(sg,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.05,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
  const lPos = new Float32Array(seg.length*3), lg = new THREE.BufferGeometry(); lg.setAttribute('position',new THREE.BufferAttribute(lPos,3));
  const mesh = new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:C.main,transparent:true,opacity:.35}));

  // ----- 変形前の形状(輪郭線)・固定壁・荷重の矢印 -----
  const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L*U,B*U,HB*U)),new THREE.LineBasicMaterial({color:C.main,transparent:true,opacity:.4}));
  ghost.position.set(L*U/2,0,0);
  const wallG = new THREE.BoxGeometry(.25,B*U+.9,HB*U+1.2);
  const wall = new THREE.Mesh(wallG,new THREE.MeshStandardMaterial({color:new THREE.Color(C.main).lerp(new THREE.Color(C.bg),.55),roughness:.7}));
  wall.add(new THREE.LineSegments(new THREE.EdgesGeometry(wallG),new THREE.LineBasicMaterial({color:C.main,transparent:true,opacity:.5})));
  wall.position.set(-.125,0,0);
  const arrow = new THREE.ArrowHelper(new THREE.Vector3(0,0,-1),new THREE.Vector3(),1.4,new THREE.Color(C.main),.38,.26);
  scene.add(surf,mesh,ghost,wall,arrow);

  // ----- パネルの数値 -----
  const SMAX = .12*L/Math.abs(R.tip);   // 先端が梁の長さの 12% 動いて見える倍率
  el('cond').textContent = `荷重 ${+(P/1000).toFixed(2)} kN ・ ${L}×${B}×${HB} mm ・ E ${+(E/1000).toFixed(1)} GPa ・ ν ${NU}`;
  el('mesh-info').textContent = `${NX*NY*NZ} 要素 / ${R.ndof.toLocaleString()} 自由度`;
  el('tip').innerHTML = `${Math.abs(R.tip).toFixed(2)} mm<small>理論 ${Math.abs(R.tipTh).toFixed(2)}</small>`;
  el('sigma').innerHTML = `${R.sigMid.toFixed(1)} MPa<small>理論 ${R.sigTh.toFixed(1)}</small>`;
  el('scale').textContent = `×${Math.round(SMAX)}`;
  el('vmmax').textContent = R.vmMax.toFixed(0);

  return {
    theta:-1.4, phi:1.3,          // 手前(-y 側)のやや斜め上から見る
    shift:230,                    // 結果パネルが広いので大きめにずらす
    light:[0.85,1.4],
    resetViews:['home','iso'],
    home: ()=>({r:17,target:[5,0,-.6]}),
    update(t){
      const s = st.anim ? SMAX*(.5-.5*Math.cos(1.6*t)) : SMAX;
      vNode.forEach((id,n)=>put(sPos,3*n,id,s)); sg.attributes.position.needsUpdate = true; sg.computeVertexNormals();
      seg.forEach((id,n)=>put(lPos,3*n,id,s)); lg.attributes.position.needsUpdate = true;
      arrow.position.set(L*U,0,HB*U/2+s*R.tip*U+1.5);
      mesh.visible = !!st.mesh;
    },
    onTheme(c){
      cLo.set(c.main).lerp(new THREE.Color(c.bg),.88); cMd.set(c.accent); cHi.set(c.main);
      paint(); sg.attributes.color.needsUpdate = true;
      mesh.material.color.set(c.main); ghost.material.color.set(c.main);
      wall.material.color.set(c.main).lerp(new THREE.Color(c.bg),.55); wall.children[0].material.color.set(c.main);
      arrow.setColor(new THREE.Color(c.main));
    },
  };
});
