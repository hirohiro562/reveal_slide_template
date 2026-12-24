TPL3D.register('stl', ctx=>{
  const {scene, colors:C, data, state:st} = ctx;

  // (1) base64 → バイト列 → 頂点座標
  const u8 = Uint8Array.from(atob(data.stl), c=>c.charCodeAt(0));
  const dv = new DataView(u8.buffer);
  const n = dv.getUint32(80,true);
  const pos = new Float32Array(n*9);          // 3 頂点 × xyz
  for(let i=0;i<n;i++)
    for(let k=0;k<9;k++)
      pos[i*9+k] = dv.getFloat32(84+i*50+12+k*4,true);

  // (2) 中心を原点、半径を 1 にそろえる
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.center();
  g.computeBoundingSphere();
  const s = 1/g.boundingSphere.radius;
  g.scale(s,s,s);
  g.computeVertexNormals();                   // 光の当たり方の計算に必要

  // (3) 材質を付けてシーンに置く
  const mat = new THREE.MeshStandardMaterial({color:C.accent,roughness:.5,metalness:.1,side:THREE.DoubleSide});
  scene.add(new THREE.Mesh(g,mat));

  // (4) 共通部に渡す設定
  return {
    home: ()=>({r:3.8, target:[0,0,0]}),      // カメラの距離と注視点
    update(){ mat.wireframe = !!st.wire; },   // 毎フレーム呼ばれる
    onTheme(c){ mat.color.set(c.accent); },   // ダークモード切り替え時
  };
});