// =====================================================================
// view-bcc.js: BCC 格子の表示(共通部は viewer3d.js)
//   頂点(濃色)と体心(差し色)の原子、体心から 8 頂点への最近接結合、単位格子の枠。格子定数 a = 1。
//   データは使わず、ここで座標を作る。熱振動は計算結果ではなく、sin 波で揺らす演出
//   HTML: <div class="vw" data-viewer="bcc">
//     data-role="n" / "rad" / "amp"(スライダー。"-out" を付けたものが数値の表示先)
//     data-t="cell|bond|plane"(表示の ON / OFF)、data-role="gz"(軸ギズモ)
// =====================================================================
TPL3D.register('bcc', ctx=>{
  const {scene, colors:C, state, el} = ctx;

  const matA = new THREE.MeshStandardMaterial({color:0xffffff,roughness:.35,metalness:.1});   // 色は原子ごとに setColorAt で付ける
  const matB = new THREE.MeshStandardMaterial({color:new THREE.Color(C.main).lerp(new THREE.Color(C.bg),.45),roughness:.5});
  const geoA = new THREE.SphereGeometry(1,24,16), geoB = new THREE.CylinderGeometry(0.03,0.03,1,10);

  const st = {n:+el('n').value, rad:+el('rad').value, amp:+el('amp').value};
  const homeR = n=>3.5+2.2*n;
  const grp = new THREE.Group(); scene.add(grp);
  let P = [], isC = [], B = [], ph = [], atoms, bonds, edges, plane;

  // ----- 格子を作る -----
  function build(){
    while(grp.children.length){ const o = grp.children.pop(); if(o.geometry && o.geometry!==geoA && o.geometry!==geoB) o.geometry.dispose(); if(o.dispose) o.dispose(); }
    const n = st.n, o = n/2; P = []; isC = []; B = [];
    const ci = (i,j,k)=>(i*(n+1)+j)*(n+1)+k;
    for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)for(let k=0;k<=n;k++){ P.push([i-o,j-o,k-o]); isC.push(0); }
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)for(let k=0;k<n;k++){
      const c = P.length; P.push([i+.5-o,j+.5-o,k+.5-o]); isC.push(1);
      for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let d=0;d<2;d++) B.push([ci(i+a,j+b,k+d),c]);
    }
    ph = P.map(()=>[Math.random()*6.283,Math.random()*6.283,Math.random()*6.283]);   // 熱振動の位相
    atoms = new THREE.InstancedMesh(geoA,matA,P.length);
    const col = new THREE.Color(); isC.forEach((c,i)=>atoms.setColorAt(i,col.set(c ? C.accent : C.main)));
    bonds = new THREE.InstancedMesh(geoB,matB,B.length);
    const seg = []; for(let a=0;a<=n;a++)for(let b=0;b<=n;b++){ seg.push(-o,a-o,b-o,o,a-o,b-o, a-o,-o,b-o,a-o,o,b-o, a-o,b-o,-o,a-o,b-o,o); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position',new THREE.Float32BufferAttribute(seg,3));
    edges = new THREE.LineSegments(eg,new THREE.LineBasicMaterial({color:C.main,transparent:true,opacity:.45}));
    plane = new THREE.Mesh(new THREE.PlaneGeometry(n*Math.SQRT2,n),new THREE.MeshBasicMaterial({color:C.accent,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}));
    plane.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1,1,0).normalize(),new THREE.Vector3(0,0,1),new THREE.Vector3(1,-1,0).normalize()));   // (110) 面
    grp.add(atoms,bonds,edges,plane);
  }

  // ----- 毎フレームの位置更新(熱振動) -----
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), Y = new THREE.Vector3(0,1,0), pa = new THREE.Vector3(), pb = new THREE.Vector3(), dir = new THREE.Vector3();
  function place(t){
    const a = st.amp, cur = P.map((p,i)=>a ? [p[0]+a*Math.sin(3*t+ph[i][0]),p[1]+a*Math.sin(3*t+ph[i][1]),p[2]+a*Math.sin(3*t+ph[i][2])] : p);
    q.identity();
    cur.forEach((p,i)=>{ s3.set(st.rad,st.rad,st.rad); m4.compose(pa.set(p[0],p[1],p[2]),q,s3); atoms.setMatrixAt(i,m4); });
    atoms.instanceMatrix.needsUpdate = true;
    if(state.bond){
      B.forEach(([i,j],k)=>{ pa.fromArray(cur[i]); pb.fromArray(cur[j]); dir.subVectors(pb,pa); const L = dir.length();
        q.setFromUnitVectors(Y,dir.divideScalar(L)); m4.compose(pa.add(pb).multiplyScalar(.5),q,s3.set(1,L,1)); bonds.setMatrixAt(k,m4); });
      bonds.instanceMatrix.needsUpdate = true;
    }
  }

  // ----- パネルのスライダー -----
  const bind = (role,fn)=>{ const input = el(role), out = el(role+'-out');
    const dig = input.step.includes('.') ? input.step.split('.')[1].length : 0;
    input.oninput = ()=>{ fn(+input.value); out.textContent = (+input.value).toFixed(dig); }; };
  bind('n',v=>{ st.n = v; ctx.setDistance(homeR(v)); build(); });
  bind('rad',v=>{ st.rad = v; });
  bind('amp',v=>{ st.amp = v; });

  build();

  return {
    zoom: ()=>[2,30],
    far: 100,
    home: ()=>({r:homeR(st.n), target:[0,0,0]}),
    update(t){ edges.visible = state.cell; bonds.visible = state.bond; plane.visible = state.plane; place(t); },
    onTheme(c){   // 格子の形と状態はそのまま、色だけ塗り直す
      matB.color.set(c.main).lerp(new THREE.Color(c.bg),.45);
      const col = new THREE.Color(); isC.forEach((v,i)=>atoms.setColorAt(i,col.set(v ? c.accent : c.main)));
      atoms.instanceColor.needsUpdate = true;
      edges.material.color.set(c.main); plane.material.color.set(c.accent);
    },
  };
});
