// =====================================================================
// core.js: どのテンプレートでも共通の処理
//   ページ番号 / 数式(KaTeX)/ data-var の表示 / カーソル自動非表示 / reveal.js の設定
// 読み込み順: vendor/*.js → core.js → viewer3d.js → データ → view-*.js, demo-*.js
// =====================================================================

// ----- 共通の道具(デモからも使う) -----
const TPL = {
  // theme.css の変数を読む。例: TPL.css('--main') → '#363a40'
  // el を渡すと、その要素での値を読む(.vw.retro のように枠の中だけ配色を変えたとき用)
  css: (name, el=document.documentElement) => getComputedStyle(el).getPropertyValue(name).trim(),
  // '#rrggbb' に透明度を付ける(canvas は CSS の var() や color-mix() を読めないため)
  alpha(hex, a){
    const h = hex.replace('#',''), n = parseInt(h.length===3 ? h.replace(/./g,'$&$&') : h, 16);
    return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;
  },
  // 配色の 3 色(canvas や three.js で使う)
  colors(el){ return { main:TPL.css('--main',el), accent:TPL.css('--accent',el), bg:TPL.css('--bg',el) }; },
};

// ----- ページ番号(右上。表紙 .cover と、nopg を付けたスライドは付けない) -----
(function(){
  const all = document.querySelectorAll('.slides>section.slide');
  all.forEach((s,i)=>{
    if(s.classList.contains('cover') || s.classList.contains('nopg')) return;
    const d = document.createElement('div'); d.className = 'pg';
    d.innerHTML = `<b>${String(i+1).padStart(2,'0')}</b><span> / ${all.length}</span>`;
    s.appendChild(d);
  });
})();

// ----- theme.css の値を本文に表示する <span data-var="--main"></span> -----
TPL.showVars = ()=>document.querySelectorAll('[data-var]').forEach(e=>e.textContent = TPL.css(e.dataset.var));

// ----- ダークモード(濃色 --main と背景 --bg を入れ替える) -----
// 右下のボタン、または D キーで切り替える。選んだ状態はブラウザに保存され、次に開いたときも続く。
// 切り替えると TPL.onTheme(fn) で登録した関数を呼ぶ(canvas・3D のデモが色を塗り直す)。
// 元の 2 色は --main0 / --bg0 に残す(写真スライドは元の配色のまま。css/base.css)
(function(){
  const root = document.documentElement, KEY = 'tpl-theme-dark', fns = [];
  const base = { main:TPL.css('--main'), bg:TPL.css('--bg') };
  root.style.setProperty('--main0', base.main); root.style.setProperty('--bg0', base.bg);
  TPL.onTheme = fn=>fns.push(fn);
  TPL.isDark = ()=>root.classList.contains('theme-dark');
  TPL.setDark = on=>{
    root.classList.toggle('theme-dark', on);
    if(on){ root.style.setProperty('--main', base.bg); root.style.setProperty('--bg', base.main); }
    else { root.style.removeProperty('--main'); root.style.removeProperty('--bg'); }
    try{ localStorage.setItem(KEY, on ? '1' : '0'); }catch(e){}
    TPL.showVars();
    fns.forEach(fn=>fn(on));
  };
  TPL.toggleDark = ()=>TPL.setDark(!TPL.isDark());

  // 切り替えボタン(スライドの外に置くので、拡大縮小されず PDF にも出ない)
  const b = document.createElement('button');
  b.className = 'theme-btn'; b.title = 'ダークモード切り替え (D)';
  b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>';
  b.onclick = ()=>{ TPL.toggleDark(); b.blur(); };
  document.body.appendChild(b);

  let saved = false; try{ saved = localStorage.getItem(KEY)==='1'; }catch(e){}
  if(saved) TPL.setDark(true); else TPL.showVars();   // デモより先に色を決める
})();

// ----- 数式($…$ は文中、$$…$$ は別行立て。notes の中は変換しない) -----
renderMathInElement(document.querySelector('.slides'),{
  delimiters:[{left:'$$',right:'$$',display:true},{left:'$',right:'$',display:false}],
  ignoredClasses:['notes'], throwOnError:false, trust:true
});

// ----- マウスカーソルを 2 秒動かさないと消す -----
(function(){
  const root = document.documentElement; let tm;
  const wake = ()=>{ root.classList.remove('hide-cursor'); clearTimeout(tm); tm = setTimeout(()=>root.classList.add('hide-cursor'),2000); };
  ['mousemove','mousedown','wheel'].forEach(ev=>window.addEventListener(ev,wake,{passive:true})); wake();
})();

// ----- reveal.js の設定 -----
// width/height を変えるときは theme.css の --slide-w / --slide-h も合わせる
Reveal.initialize({
  width:1280, height:720, margin:0, minScale:0.1, maxScale:4,
  center:false, hash:true, progress:true, controls:false,
  slideNumber:false, transition:'none', backgroundTransition:'none',
  keyboard:{ 68:()=>TPL.toggleDark() },   // D キーでダークモード
  plugins:[RevealNotes]
});

// ----- デモ用: スライドが表示中のときだけ毎フレーム fn を呼ぶ -----
// fn(entered) の entered は、そのスライドに来た最初のフレームだけ true
TPL.whilePresent = (section, fn)=>{
  let was = false;
  (function loop(){
    const now = section.classList.contains('present');
    if(now) fn(!was);
    was = now;
    requestAnimationFrame(loop);
  })();
};
