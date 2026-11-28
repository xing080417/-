/* ============================================================
 *  custom.js —— 「自定义」页：把 config.js 里的配置变成可视化开关
 *
 *  所有控件都直接改 CFG，改完立刻生效（不需要刷新）。
 *  想加一个可调项：① 在 config.js 的 DEF 里加字段
 *                 ② 在这里加一个控件，data-cfg 指向那个字段名
 * ============================================================ */
window.CUSTOM = (function () {
  'use strict';

  var SWATCHES = ['#2563eb', '#0d9488', '#7c3aed', '#d97706', '#dc2626', '#0f172a'];

  function seg(name, cur, options) {
    return '<div class="seg">' + options.map(function (o) {
      return '<button class="seg-btn' + (cur === o.v ? ' on' : '') +
        '" data-cfg="' + name + '" data-val="' + o.v + '">' + o.t + '</button>';
    }).join('') + '</div>';
  }

  function view() {
    var c = CFG.value;
    /* 没在面板里改过时，当前值以 theme.css 为准 */
    var cs = getComputedStyle(document.documentElement);
    var curPrimary = (c.primary || cs.getPropertyValue('--primary').trim() || '#2563eb').toLowerCase();
    var curRadius = c.radius || parseInt(cs.getPropertyValue('--radius'), 10) || 14;
    var curFont = Math.round((c.fontScale || 1) * 100);
    var h = [];

    h.push('<div class="page-hd"><h2>自定义站点</h2>' +
      '<p>所有改动即时生效，自动保存在本机浏览器；刷新不会丢</p>' +
      '<div class="sp"><button class="btn sm" data-go="#/dashboard">回到概览</button>' +
      '<button class="btn sm primary" id="cf-reset">恢复默认</button></div></div>');

    h.push('<div class="grid g2">');

    /* ---- 外观 ---- */
    h.push('<div class="card"><div class="card-hd"><h3>外观</h3><span class="hint">颜色与尺寸</span></div>' +
      '<div class="card-bd">' +
      '<div class="field"><label>主色调</label><div class="swatches">' +
      SWATCHES.map(function (col) {
        return '<span class="sw' + (curPrimary === col ? ' on' : '') +
          '" data-cfg="primary" data-val="' + col + '" style="background:' + col + '"></span>';
      }).join('') +
      '<input type="color" id="cf-color" value="' + curPrimary + '">' +
      '</div></div>' +
      '<div class="field" style="margin-top:14px"><label>卡片圆角：<b id="cf-radius-v">' + curRadius + ' px</b></label>' +
      '<input type="range" id="cf-radius" min="0" max="24" step="2" value="' + curRadius + '"></div>' +
      '<div class="field" style="margin-top:14px"><label>全局字号：<b id="cf-font-v">' + curFont + '%</b></label>' +
      '<input type="range" id="cf-font" min="85" max="125" step="5" value="' + curFont + '"></div>' +
      '</div></div>');

    /* ---- 布局 ---- */
    h.push('<div class="card"><div class="card-hd"><h3>布局</h3><span class="hint">行列疏密与侧边栏</span></div>' +
      '<div class="card-bd">' +
      '<div class="field"><label>内容密度</label>' +
      seg('density', c.density, [{ v: 'compact', t: '紧凑' }, { v: 'normal', t: '常规' }, { v: 'loose', t: '宽松' }]) +
      '</div>' +
      '<div class="field" style="margin-top:14px"><label>内容宽度</label>' +
      seg('width', c.width, [{ v: 'wide', t: '宽屏' }, { v: 'normal', t: '标准' }, { v: 'narrow', t: '窄屏' }]) +
      '</div>' +
      '<div class="field" style="margin-top:14px"><label>侧边栏</label>' +
      seg('side', c.side, [{ v: 'show', t: '显示' }, { v: 'wide', t: '加宽' }, { v: 'hide', t: '隐藏' }]) +
      '</div>' +
      '<div class="note info" style="margin-top:14px"><span class="ico">i</span>' +
      '<div>隐藏侧边栏后，可以用手机底部导航或浏览器地址栏的 <code>#/dashboard</code> 切换页面。</div></div>' +
      '</div></div>');

    /* ---- 语言 ---- */
    h.push('<div class="card"><div class="card-hd"><h3>语言</h3><span class="hint">界面框架中英切换</span></div>' +
      '<div class="card-bd">' +
      '<div class="field"><label>界面语言</label>' +
      seg('lang', c.lang, [{ v: 'zh', t: '中文' }, { v: 'en', t: 'English' }]) +
      '</div>' +
      '<div class="note warn" style="margin-top:14px"><span class="ico">!</span>' +
      '<div>英文模式是把「i18n.js 对照表」里的词条替换成英文，动态句子（如"还需 12 天"）仍是中文。' +
      '想翻译更多内容，就往 <code>i18n.js</code> 的 DICT 里加一行。</div></div>' +
      '</div></div>');

    /* ---- 文案 ---- */
    h.push('<div class="card"><div class="card-hd"><h3>文案</h3><span class="hint">系统名与导航文字</span></div>' +
      '<div class="card-bd">' +
      '<div class="row2"><div class="field"><label>系统名称</label>' +
      '<input id="cf-brand" type="text" value="' + U.esc(c.brand) + '"></div>' +
      '<div class="field"><label>副标题</label>' +
      '<input id="cf-sub" type="text" value="' + U.esc(c.brandSub) + '"></div></div>' +
      '<div class="nav-edit">' +
      Object.keys(c.nav).map(function (k) {
        return '<div class="field"><label>' + k + '</label>' +
          '<input class="cf-nav" data-key="' + k + '" type="text" value="' + U.esc(c.nav[k]) + '"></div>';
      }).join('') +
      '</div>' +
      '</div></div>');

    h.push('</div>');

    /* ---- 练习提示 ---- */
    h.push('<div class="card" style="margin-top:14px"><div class="card-hd"><h3>想练手？从这 6 件事开始</h3>' +
      '<span class="hint">都是改一行就能看到效果</span></div><div class="card-bd tight">' +
      '<table class="tbl"><thead><tr><th style="width:60px">难度</th><th>练什么</th><th>改哪里</th></tr></thead><tbody>' +
      '<tr><td><span class="badge ok">★</span></td><td>把左上角名字改成自己的</td><td>本页「文案」里的系统名称，或 <code>config.js</code> 的 <code>DEF.brand</code></td></tr>' +
      '<tr><td><span class="badge ok">★</span></td><td>换主色调（全班一眼能看出区别）</td><td>本页「外观」→ 主色调，或 <code>app.css</code> 的 <code>--primary</code></td></tr>' +
      '<tr><td><span class="badge ok">★★</span></td><td>把卡片改成更紧凑 / 更松散</td><td>本页「布局」→ 内容密度，或 <code>app.css</code> 里 <code>body.compact</code> 那几行</td></tr>' +
      '<tr><td><span class="badge warn">★★</span></td><td>加一条新线路 / 新广告位</td><td><code>data.js</code> 的 <code>ROUTES</code> 与 <code>SLOT_SEED</code>，照抄一条改名字和坐标</td></tr>' +
      '<tr><td><span class="badge warn">★★★</span></td><td>让英文模式多翻译 10 个词</td><td><code>i18n.js</code> 的 <code>DICT</code>，一行一个 <code>‘中文’: ‘English’</code></td></tr>' +
      '<tr><td><span class="badge danger">★★★★</span></td><td>改排期算法：优先同线路的点位</td><td><code>schedule.js</code> 的 <code>recommend()</code> 里 <code>sameRoute ? 6 : 0</code> 把它调大</td></tr>' +
      '</tbody></table></div></div>');

    return '<div id="cf-page">' + h.join('') + '</div>';
  }

  /* ---------- 交互 ---------- */
  function mount() {
    var view = document.getElementById('cf-page');
    if (!view) return;

    view.addEventListener('click', function (e) {
      var sw = e.target.closest('[data-cfg][data-val]');
      if (sw) {
        var patch = {};
        patch[sw.getAttribute('data-cfg')] = sw.getAttribute('data-val');
        CFG.set(patch);
        APP.render();            // 重新渲染，顺带刷新选中态与语言
        return;
      }
      if (e.target.closest('#cf-reset')) {
        if (!window.confirm('恢复默认外观和文案？（不会影响投放单数据）')) return;
        CFG.reset();
        APP.render();
        APP.toast('已恢复默认配置', 'ok');
      }
    });

    var color = document.getElementById('cf-color');
    if (color) color.addEventListener('input', function () {
      CFG.set({ primary: color.value });
      APP.render();
    });

    var radius = document.getElementById('cf-radius');
    if (radius) radius.addEventListener('input', function () {
      document.getElementById('cf-radius-v').textContent = radius.value + ' px';
      CFG.set({ radius: Number(radius.value) });
    });

    var font = document.getElementById('cf-font');
    if (font) font.addEventListener('input', function () {
      document.getElementById('cf-font-v').textContent = font.value + '%';
      CFG.set({ fontScale: Number(font.value) / 100 });
    });

    var brand = document.getElementById('cf-brand');
    if (brand) brand.addEventListener('input', function () {
      CFG.set({ brand: brand.value.trim() || '广告投放管理' });
    });

    var sub = document.getElementById('cf-sub');
    if (sub) sub.addEventListener('input', function () {
      CFG.set({ brandSub: sub.value });
    });

    Array.prototype.forEach.call(document.querySelectorAll('.cf-nav'), function (inp) {
      inp.addEventListener('input', function () {
        var patch = { nav: {} };
        patch.nav[inp.getAttribute('data-key')] = inp.value;
        CFG.set(patch);
      });
    });
  }

  return { view: view, mount: mount };
})();