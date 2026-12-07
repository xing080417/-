/* ============================================================
 *  api.js —— 可选的后端同步层（不写后端也能用）
 *
 *  规则很简单：
 *   · 双击 index.html 打开（file://）→ 纯本地模式，数据存 localStorage
 *   · 用 node server.js 启动后访问（http://）→ 自动切到服务端模式，
 *     数据存到服务器上的 data/db.json，多台电脑看到的是同一份
 *
 *  接口只有 4 个：
 *     GET  /api/ping    健康检查，前端据此判断有没有后端
 *     GET  /api/state   取整份数据
 *     PUT  /api/state   整份写回
 *     POST /api/reset   清空（恢复演示数据由前端推送覆盖）
 * ============================================================ */
window.API = (function () {
  'use strict';

  var enabled = false;
  var timer = null;
  var pending = null;

  /* 把整份状态推给服务器（250ms 防抖，避免连续操作刷爆请求） */
  function push(state) {
    pending = state;
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (!pending) return;
      var body = JSON.stringify(pending);
      pending = null;
      fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: body
      }).catch(function () { /* 断网就静默失败，本地 localStorage 仍然是完整的 */ });
    }, 250);
  }

  function markServer(on) {
    enabled = on;
    window.REMOTE_MODE = on;
    var el = document.getElementById('side-mode');
    if (el) el.textContent = on ? '服务端数据 · 实时同步' : '本地演示数据（未连后端）';
    var b = document.querySelector('.side-foot b');
    if (b && on) b.innerHTML = '<span class="dot"></span>后端已连接';
  }

  function waitApp(then) {
    if (window.APP && window.APP.render) return then();
    setTimeout(function () { waitApp(then); }, 120);
  }

  function boot() {
    /* 双击打开 / 没有服务器 → 直接本地模式 */
    if (location.protocol === 'file:') { markServer(false); return; }

    fetch('/api/ping', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (info) {
        if (!info || !info.ok) { markServer(false); return; }
        return fetch('/api/state', { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (s) {
            var hasServerData = !!(s && s.slots && s.orders);
            if (hasServerData) {
              var ok = DB.replace(s);
              if (ok) waitApp(function () { window.APP.render(); });
            }
            DB.useRemote({ save: push });
            markServer(true);
            /* 服务器上还没有数据（第一次运行）→ 把本地这份演示数据推上去 */
            if (!hasServerData) DB.save();
          });
      })
      .catch(function () { markServer(false); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  return {
    get enabled() { return enabled; },
    boot: boot,
    push: push
  };
})();