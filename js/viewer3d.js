// =====================================================================
// viewer3d.js: 3D ビューアの共通部(three.js。Z 軸が上、Blender 風の視点操作)
//   担当: シーン / 照明 / カメラ / マウス操作 / 視点ボタン / ON・OFF ボタン / 軸ギズモ / 描画ループ
//   読み込み順: three.min.js → core.js → viewer3d.js → データ(*-data.js)→ view-*.js
//
//   HTML(id は使わず、枠の中を data-role で探す。同じ種類を何枚置いてもよい):
//     <div class="vw glass" data-viewer="種類" data-src="データ名">
//       <canvas class="gl" data-role="gl"></canvas>
//       <canvas class="gz" data-role="gz" width="300" height="300"></canvas>   ← 軸ギズモ(省略可)
//       <button data-t="名前">   押すたびに ctx.state.名前 が ON / OFF
//       <button data-v="front|side|top|iso|home">   視点の切り替え
//
//   表示の種類を足すとき:
//     TPL3D.register('種類', ctx => {
//       // ctx: { box, scene, camera, colors, data, state, el(role), setView({r,target}), setDistance(r) }
//       return {
//         home: () => ({r, target:[x,y,z]}),   // 必須: 今の基準の距離と注視点
//         update(t){},                          // 毎フレーム(t は表示していた秒数)
//         onTheme(colors){},                    // ダークモード切り替え
//         theta, phi,                           // 斜めから見る向き
//         front,                                // 正面の theta
//         shift,                                // 右のパネルを避けて中心を左へずらす量 [px]
//         light: [環境光, 平行光],              // 照明の強さ
//         far,                                  // 描画する最大の距離
//         zoom: () => [最小距離, 最大距離],
//         resetViews: ['home'],                 // 距離と注視点も戻す視点ボタン
//       };
//     });
// =====================================================================
const TPL3D = (function(){
  const W = 1168, H = 534;   // css/demos.css の .vw の幅・高さと合わせる(非表示のスライドは実寸が取れないため固定)

  function showError(box, msg){
    const d = document.createElement('div');
    d.style.cssText = 'position:absolute;left:24px;top:24px;right:24px;z-index:6;padding:14px 18px;border:2px solid var(--accent);border-radius:12px;background:var(--bg);color:var(--main);white-space:pre-wrap';
    d.textContent = '3D ビューアを表示できません: ' + msg;
    box.appendChild(d);
  }

  // 1 つの枠を作る。戻り値は毎フレーム呼ぶ関数
  function create(box, setup){
    const gl = box.querySelector('[data-role=gl]');
    if(!gl) throw new Error('枠の中に <canvas data-role="gl"> がありません');
    const src = box.dataset.src, data = window.DATA && window.DATA[src];
    // data-fallback を付けた枠は、データが無くても表示の種類の側で代わりを作る
    if(src && !data && !box.hasAttribute('data-fallback')) throw new Error(`データ "${src}" が見つかりません。data-src の名前と、データの .js の読み込みを確認してください`);
    const colors = TPL.colors(box);

    // ----- シーン -----
    const renderer = new THREE.WebGLRenderer({canvas:gl,antialias:true,alpha:true});
    renderer.setPixelRatio(2); renderer.setSize(W,H,false);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35,W/H,0.1,2000);
    camera.up.set(0,0,1); scene.add(camera);
    const al = new THREE.AmbientLight(0xffffff,0.8); scene.add(al);
    const dl = new THREE.DirectionalLight(0xffffff,1.5); dl.position.set(-1,1,2); camera.add(dl); dl.target.position.set(0,0,-1); camera.add(dl.target);

    // ----- 状態 -----
    const view = {theta:0,phi:0,r:1,target:new THREE.Vector3()};
    let goal = null, drag = null, t = 0;
    const state = {};
    box.querySelectorAll('[data-t]').forEach(b=>state[b.dataset.t] = b.classList.contains('on'));
    const ctx = {
      box, scene, camera, colors, data, state,
      el: role=>box.querySelector(`[data-role=${role}]`),
      // モデルを切り替えたときなど: 距離と注視点を移し、斜めの向きへ回す
      setView(d){ view.r = d.r; view.target.set(...d.target); goal = {theta:cfg.theta,phi:cfg.phi}; },
      // 向きと注視点はそのままで、距離だけ変える
      setDistance(r){ view.r = r; },
    };
    const cfg = {theta:-1.05, phi:1.15, front:-Math.PI/2, shift:150, resetViews:['home']};   // 表示の種類ごとに上書きする
    Object.assign(cfg, setup(ctx));
    if(cfg.far) camera.far = cfg.far;
    camera.setViewOffset(W,H,cfg.shift,0,W,H);   // 投影行列もここで更新される
    if(cfg.light) [al.intensity,dl.intensity] = cfg.light;
    // 最初は回転させずに、基準の位置から表示する(setup の中で setView を呼んでいても同じ)
    const home = cfg.home(); view.r = home.r; view.target.set(...home.target);
    view.theta = cfg.theta; view.phi = cfg.phi; goal = null;

    // ----- カメラ(球座標。goal があればそこへ補間) -----
    const wrap = a=>Math.atan2(Math.sin(a),Math.cos(a));
    function cam(){
      if(goal){
        view.theta += wrap(goal.theta-view.theta)*.18; view.phi += (goal.phi-view.phi)*.18;
        if(Math.abs(wrap(goal.theta-view.theta))<.002 && Math.abs(goal.phi-view.phi)<.002){ view.theta = goal.theta; view.phi = goal.phi; goal = null; }
      } else if(state.auto && !drag) view.theta += .005;
      const s = Math.sin(view.phi);
      camera.position.set(view.target.x+view.r*s*Math.cos(view.theta),view.target.y+view.r*s*Math.sin(view.theta),view.target.z+view.r*Math.cos(view.phi));
      camera.lookAt(view.target); camera.updateMatrixWorld();
    }
    function goView(k){
      const VIEWS = {front:[cfg.front,Math.PI/2],side:[0,Math.PI/2],top:[cfg.front,.001],iso:[cfg.theta,cfg.phi],home:[cfg.theta,cfg.phi]};
      goal = {theta:VIEWS[k][0],phi:VIEWS[k][1]};
      if(cfg.resetViews.includes(k)){ const d = cfg.home(); view.target.set(...d.target); view.r = d.r; }
    }

    // ----- マウス操作: 左=回転、右/中/Shift+左=移動、ホイール=拡大縮小 -----
    gl.addEventListener('contextmenu',e=>e.preventDefault());
    gl.addEventListener('pointerdown',e=>{ gl.setPointerCapture(e.pointerId); drag = {x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey}; goal = null; gl.style.cursor = 'grabbing'; });
    gl.addEventListener('pointermove',e=>{ if(!drag) return;
      const k = W/gl.getBoundingClientRect().width, dx = (e.clientX-drag.x)*k, dy = (e.clientY-drag.y)*k; drag.x = e.clientX; drag.y = e.clientY;
      if(drag.pan){ const u = 2*view.r*Math.tan(camera.fov*Math.PI/360)/H, e4 = camera.matrixWorld.elements;
        view.target.x += (-dx*e4[0]+dy*e4[4])*u; view.target.y += (-dx*e4[1]+dy*e4[5])*u; view.target.z += (-dx*e4[2]+dy*e4[6])*u; }
      else { view.theta -= dx*.008; view.phi = Math.max(.001,Math.min(Math.PI-.001,view.phi-dy*.008)); } });
    const up = ()=>{ drag = null; gl.style.cursor = 'grab'; }; gl.addEventListener('pointerup',up); gl.addEventListener('pointercancel',up);
    gl.addEventListener('wheel',e=>{ e.preventDefault();
      const [lo,hi] = cfg.zoom ? cfg.zoom() : [cfg.home().r*.2, cfg.home().r*4];
      view.r = Math.max(lo,Math.min(hi,view.r*Math.exp(e.deltaY*.0012))); },{passive:false});

    // ----- ボタン -----
    box.querySelectorAll('[data-t]').forEach(b=>b.onclick = ()=>{ const k = b.dataset.t; state[k] = !state[k]; b.classList.toggle('on',state[k]); b.blur(); });
    box.querySelectorAll('[data-v]').forEach(b=>b.onclick = ()=>{ goView(b.dataset.v); b.blur(); });

    // ----- 軸ギズモ(クリックでその軸方向から見る。canvas がある枠だけ) -----
    const gz = box.querySelector('[data-role=gz]'), g2 = gz && gz.getContext('2d');
    let hits = [];
    function gizmo(){
      const O = 150, R = 104; g2.clearRect(0,0,300,300); hits = [];
      const inv = camera.quaternion.clone().invert(), items = [];
      [['X',1,0,0],['Y',0,1,0],['Z',0,0,1]].forEach(([l,x,y,z])=>[1,-1].forEach(s=>{ const p = new THREE.Vector3(x*s,y*s,z*s).applyQuaternion(inv); items.push({l,s,p,d:[x*s,y*s,z*s]}); }));
      items.sort((a,b)=>a.p.z-b.p.z);   // 奥から描く
      g2.font = `600 28px ${TPL.css('--font')}`; g2.textAlign = 'center'; g2.textBaseline = 'middle';
      items.forEach(it=>{ const px = O+it.p.x*R, py = O-it.p.y*R, pos = it.s>0;
        if(pos){ g2.strokeStyle = colors.main; g2.lineWidth = 5; g2.beginPath(); g2.moveTo(O,O); g2.lineTo(px,py); g2.stroke(); }
        g2.beginPath(); g2.arc(px,py,pos?25:15,0,7); g2.fillStyle = pos ? colors.accent : TPL.alpha(colors.bg,.75); g2.fill(); g2.lineWidth = 3; g2.strokeStyle = colors.main; g2.stroke();
        if(pos){ g2.fillStyle = colors.main; g2.fillText(it.l,px,py+1); }
        hits.push({px,py,r:pos?25:15,d:it.d}); });
    }
    if(gz) gz.addEventListener('click',e=>{ const r = gz.getBoundingClientRect(), x = (e.clientX-r.left)*300/r.width, y = (e.clientY-r.top)*300/r.height; let best = null, bd = 1e9;
      hits.forEach(h=>{ const d = Math.hypot(h.px-x,h.py-y); if(d<h.r+6 && d<bd){ bd = d; best = h; } }); if(!best) return;
      const [dx,dy,dz] = best.d; goal = dz ? {theta:view.theta,phi:dz>0?.001:Math.PI-.001} : {theta:Math.atan2(dy,dx),phi:Math.PI/2}; });

    // ----- ダークモード切り替え -----
    TPL.onTheme(()=>{ Object.assign(colors,TPL.colors(box)); if(cfg.onTheme) cfg.onTheme(colors); });

    return ()=>{ t += 1/60; cam(); if(cfg.update) cfg.update(t); renderer.render(scene,camera); if(gz) gizmo(); };
  }

  // data-viewer="type" の枠を登録する。WebGL は同時に作れる数に限りがあるので、初めて表示したときに作る
  function register(type, setup){
    document.querySelectorAll(`.vw[data-viewer="${type}"]`).forEach(box=>{
      let frame = null, failed = false;
      TPL.whilePresent(box.closest('section'), ()=>{
        if(failed) return;
        try{ if(!frame) frame = create(box, setup); frame(); }
        catch(e){ failed = true; showError(box, e.message); console.error(e); }
      });
    });
  }
  return { register };
})();
