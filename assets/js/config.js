/* ============================================================
 *  config.js —— 站点配置层（"可编辑网站"的地基）
 *
 *  这里集中存放所有"可以改的东西"：系统名称、导航文字、主色调、
 *  布局密度、内容宽度、侧边栏、字号、圆角、语言……
 *  页面上的「自定义」页就是改这个对象，改完立刻生效并写进 localStorage。
 *
 *  想手工改：直接改 DEF 里的默认值即可（改完刷新页面就能看到）。
 * ============================================================ */
window.CFG = (function () {
  'use strict';

  var KEY = 'adp_cfg_v1';

  /* ---------- 默认配置 ----------
   *  文字与导航从 content.js 读（想改文案就去改那个文件）；
   *  颜色 / 圆角 / 字号默认留空，表示"用 theme.css 里的值"，
   *  只有当你在「自定义」页调过，才会写进这里覆盖主题文件。
   * ---------------------------------------------------------- */
  var C = window.CONTENT || {};
  var DEF = {
    brand: C.brand || '广告投放管理',                    // 取自 content.js
    brandSub: C.brandSub || '湖州 · 公交 / 轨道',         // 取自 content.js
    lang: 'zh',                     // zh 中文 / en 英文（界面框架）
    primary: '',                    // 空 = 跟随 theme.css 的 --primary
    radius: 0,                      // 0 = 跟随 theme.css 的 --radius
    fontScale: 1,                   // 全局字号倍数（1 = 正常）
    density: 'normal',              // compact 紧凑 / normal 常规 / loose 宽松
    width: 'normal',                // wide 宽屏 / normal 标准 / narrow 窄屏
    side: 'show',                   // show 显示 / hide 隐藏 / wide 加宽
    nav: C.nav ? clone(C.nav) : {
      dashboard: '数据概览',
      plan: '智能方案',
      map: '广告位地图',
      schedule: '智能排期',
      calendar: '排期日历',
      monitor: '投放监控',
      orders: '投放单管理',
      custom: '自定义'
    }
  };

  var EN_NAV = {
    dashboard: 'Dashboard', plan: 'AI Plan', map: 'Map', schedule: 'Scheduling',
    calendar: 'Calendar', monitor: 'Monitor', orders: 'Orders', custom: 'Customize'
  };

  var cfg = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function load() {
    var base = clone(DEF);
    try {
      var raw = window.localStorage.getItem(KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        Object.keys(obj).forEach(function (k) {
          if (k === 'nav') {
            Object.keys(obj.nav).forEach(function (n) { base.nav[n] = obj.nav[n]; });
          } else if (obj[k] !== undefined && obj[k] !== null) {
            base[k] = obj[k];
          }
        });
      }
    } catch (e) { /* localStorage 不可用就用默认值 */ }
    return base;
  }

  function save() {
    try { window.localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {}
  }

  /* ---------- 颜色计算：一个主色派生出深色和浅色 ---------- */
  function hexToRgb(h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function mix(hex, target, ratio) {
    var c = hexToRgb(hex);
    var t = hexToRgb(target);
    var r = Math.round(c.r + (t.r - c.r) * ratio);
    var g = Math.round(c.g + (t.g - c.g) * ratio);
    var b = Math.round(c.b + (t.b - c.b) * ratio);
    return '#' + [r, g, b].map(function (v) {
      return ('0' + v.toString(16)).slice(-2);
    }).join('');
  }

  /* ---------- 导航文字：只替换文字节点，保留图标和角标 ---------- */
  function setNavLabel(a, text) {
    Array.prototype.slice.call(a.childNodes).forEach(function (n) {
      if (n.nodeType === 3 && n.textContent.trim()) a.removeChild(n);
    });
    var badge = a.querySelector('.num');
    var node = document.createTextNode(text);
    if (badge) a.insertBefore(node, badge);
    else a.appendChild(node);
  }

  /* ---------- 应用配置到页面 ---------- */
  function apply() {
    if (!cfg) cfg = load();
    var root = document.documentElement;

    /* 颜色 / 圆角 / 字号：只有用户改过才写成内联样式，否则交给 theme.css */
    if (cfg.primary) {
      root.style.setProperty('--primary', cfg.primary);
      root.style.setProperty('--primary-2', mix(cfg.primary, '#000000', 0.16));
      root.style.setProperty('--primary-soft', mix(cfg.primary, '#ffffff', 0.90));
    } else {
      root.style.removeProperty('--primary');
      root.style.removeProperty('--primary-2');
      root.style.removeProperty('--primary-soft');
    }
    if (cfg.radius) root.style.setProperty('--radius', cfg.radius + 'px');
    else root.style.removeProperty('--radius');
    if (cfg.fontScale && cfg.fontScale !== 1) root.style.setProperty('--font-scale', cfg.fontScale);
    else root.style.removeProperty('--font-scale');
    root.lang = cfg.lang === 'en' ? 'en' : 'zh-CN';

    /* 布局类名（先清掉旧的，再挂新的） */
    var b = document.body;
    if (b) {
      b.className = b.className
        .replace(/\b(side|d|w)-(show|hide|wide|compact|normal|loose|narrow)\b/g, '')
        .replace(/\s+/g, ' ').trim();
      b.classList.add('side-' + cfg.side, 'd-' + cfg.density, 'w-' + cfg.width);
    }

    /* 品牌名 */
    var h1 = document.querySelector('.brand h1');
    var p = document.querySelector('.brand p');
    if (h1) h1.textContent = cfg.brand;
    if (p) p.textContent = cfg.brandSub;

    /* 导航文字 */
    var labels = cfg.lang === 'en' ? EN_NAV : cfg.nav;
    Array.prototype.forEach.call(document.querySelectorAll('#nav a'), function (a) {
      var k = a.getAttribute('data-route');
      if (k && labels[k]) setNavLabel(a, labels[k]);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#mobile-nav a'), function (a) {
      var k = a.getAttribute('data-route');
      if (k && labels[k]) a.textContent = labels[k];
    });

    /* 浏览器标签页标题 */
    document.title = cfg.brand + (cfg.lang === 'en' ? ' · Ad Placement' : ' · 广告投放管理系统');
  }

  function set(patch) {
    Object.keys(patch).forEach(function (k) {
      if (k === 'nav') {
        Object.keys(patch.nav).forEach(function (n) { cfg.nav[n] = patch.nav[n]; });
      } else {
        cfg[k] = patch[k];
      }
    });
    save();
    apply();
  }

  function reset() {
    cfg = clone(DEF);
    save();
    apply();
  }

  cfg = load();

  return {
    get value() { return cfg; },
    DEF: DEF, EN_NAV: EN_NAV,
    set: set, reset: reset, apply: apply, save: save,
    mix: mix
  };
})();