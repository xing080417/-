/* ============================================================
 *  monitor.js —— 投放监控
 *  实时监视：投放中任务的进度 / 曝光估算 / 到期提醒 / 异常告警，
 *  支持开启-关闭自动刷新与刷新频率切换（3s / 5s / 10s）。
 * ============================================================ */
window.MON = (function () {
  var timer = null;
  var freq = 5000;
  var lastRefresh = '';
  var beats = [];
  var exposure = {};

  function statusText(s) {
    return { active: '投放中', pending: '待上线', waiting: '排队中', ended: '已结束' }[s] || s;
  }

  function expOf(o) {
    var slot = DB.slot(o.slotId);
    var daily = slot ? slot.daily : 5000;
    var elapsed = Math.max(0, Math.min(U.diffDays(o.start, U.today()) + 1, U.diffDays(o.start, o.end) + 1));
    var base = Math.round(daily * elapsed * 0.82);
    if (exposure[o.id] === undefined) exposure[o.id] = base;
    return exposure[o.id];
  }

  function running() {
    return DB.orders.filter(function (o) { return o.status === 'active'; })
      .sort(function (a, b) { return a.end < b.end ? -1 : 1; });
  }
  function upcoming() {
    return DB.orders.filter(function (o) { return o.status === 'pending'; })
      .sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  }

  function stats() {
    var t = U.today();
    var run = running();
    var soon = run.filter(function (o) { return U.diffDays(t, o.end) <= 3; });
    return {
      running: run.length,
      upcoming: upcoming().length,
      soon: soon.length,
      alerts: SCH.alerts().length
    };
  }

  function taskRow(o) {
    var slot = DB.slot(o.slotId);
    var total = U.diffDays(o.start, o.end) + 1;
    var done = Math.max(0, Math.min(total, U.diffDays(o.start, U.today()) + 1));
    var p = U.pct(done, total);
    var left = U.diffDays(U.today(), o.end);
    var leftTxt = left < 0 ? '已过期 ' + Math.abs(left) + ' 天' : '剩余 ' + (left + 1) + ' 天';
    return '<div class="li-row">' +
      '<div style="flex:1;min-width:0">' +
      '<div class="t">《' + U.esc(o.adTitle) + '》 ' +
      (left < 0 ? '<span class="badge danger">超期</span>' : left <= 3 ? '<span class="badge warn">临期</span>' : '<span class="badge ok">正常</span>') +
      '</div>' +
      '<div class="d">' + U.esc(slot ? slot.name : o.slotId) + ' · ' + U.esc(o.client) + ' · ' +
      o.start + ' → ' + o.end + '</div>' +
      '<div class="gantt" style="height:8px;margin-top:7px"><div class="seg-mine" style="left:0;width:' + p + '%"></div></div>' +
      '<div class="d" style="margin-top:4px">进度 ' + done + '/' + total + ' 天（' + p + '%）· 估算曝光 ' +
      '<b data-exposure="' + o.id + '">' + expOf(o).toLocaleString('zh-CN') + '</b> 次</div>' +
      '</div>' +
      '<div class="right" style="flex:0 0 auto">' +
      '<div class="badge ' + (left < 0 ? 'danger' : left <= 3 ? 'warn' : 'primary') + '">' + leftTxt + '</div>' +
      '<div style="margin-top:7px;display:flex;gap:5px">' +
      '<button class="btn sm" data-mon="extend" data-order="' + o.id + '">续投</button>' +
      '<button class="btn sm danger" data-mon="end" data-order="' + o.id + '">下架</button>' +
      '</div></div></div>';
  }

  function alertRow(a) {
    var cls = a.level === 'error' ? 'danger' : a.level === 'warn' ? 'warn' : 'info';
    return '<div class="li-row">' +
      '<div style="flex:1;min-width:0"><div class="t">' +
      '<span class="badge ' + cls + '">' + U.esc(a.title) + '</span></div>' +
      '<div class="d" style="line-height:1.6">' + U.esc(a.text) + '</div></div>' +
      '<div class="right">' +
      (a.code === 'ENDING' || a.code === 'EXPIRED'
        ? '<button class="btn sm primary" data-mon="handle" data-code="' + a.code + '" data-order="' + (a.orderId || '') + '" data-slot="' + (a.slotId || '') + '">处理</button>'
        : a.code === 'IDLE'
          ? '<button class="btn sm" data-mon="idle" data-slot="' + a.slotId + '">去排期</button>'
          : '') +
      '</div></div>';
  }

  function view() {
    var s = stats();
    var alerts = SCH.alerts();
    var logs = beats.concat(DB.logs).slice(0, 24);

    var html = [];
    html.push('<div class="page-hd"><h2>投放监控</h2>' +
      '<p>实时跟踪投放进度、曝光估算与异常告警</p><div class="sp">' +
      '<span class="muted" style="font-size:12px;color:#64748b">' +
      '<span class="pulse" id="mon-pulse" style="' + (timer ? '' : 'background:#94a3b8;animation:none') + '"></span>' +
      '<span id="mon-state">' + (timer ? '监视中' : '已暂停') + '</span> · 最后刷新 <b id="mon-last">' + (lastRefresh || '—') + '</b></span>' +
      '<select class="btn" id="mon-freq" style="padding:5px 8px">' +
      '<option value="3000"' + (freq === 3000 ? ' selected' : '') + '>3 秒</option>' +
      '<option value="5000"' + (freq === 5000 ? ' selected' : '') + '>5 秒</option>' +
      '<option value="10000"' + (freq === 10000 ? ' selected' : '') + '>10 秒</option>' +
      '</select>' +
      '<button class="btn ' + (timer ? '' : 'primary') + ' sm" id="mon-toggle">' + (timer ? '暂停监视' : '开启监视') + '</button>' +
      '</div></div>');

    html.push('<div class="grid g4" style="margin-bottom:14px">' +
      kpi('投放中', s.running, '个广告位正在展示', '◉', 'var(--primary)') +
      kpi('待上线', s.upcoming, '已排期待开始', '◷', 'var(--info)') +
      kpi('72 小时内到期', s.soon, '建议提前续投', '!', 'var(--warn)') +
      kpi('告警', s.alerts, '含过期与空置', '⚠', 'var(--danger)') +
      '</div>');

    html.push('<div class="grid g-2-1">');

    html.push('<div class="card"><div class="card-hd"><h3>正在投放</h3>' +
      '<span class="hint">按到期时间排序</span>' +
      '<div class="sp"><span class="badge gray">共 ' + running().length + ' 条</span></div></div>' +
      '<div class="card-bd tight" id="mon-tasks">' +
      (running().length ? running().map(taskRow).join('') : '<div class="empty"><span class="big">◎</span>暂无正在投放的广告</div>') +
      '</div></div>');

    html.push('<div style="display:flex;flex-direction:column;gap:14px">' +
      '<div class="card"><div class="card-hd"><h3>异常告警</h3>' +
      '<div class="sp"><span class="badge ' + (alerts.length ? 'danger' : 'ok') + '">' + alerts.length + ' 条</span></div></div>' +
      '<div class="card-bd tight" style="max-height:320px;overflow:auto">' +
      (alerts.length ? alerts.slice(0, 8).map(alertRow).join('') : '<div class="empty">一切正常</div>') +
      '</div></div>' +
      '<div class="card"><div class="card-hd"><h3>事件日志</h3><span class="hint">系统与人工操作记录</span></div>' +
      '<div class="card-bd"><div class="log-list" id="mon-logs">' + logs.map(function (l) {
        var lv = l.level === 'error' ? 'error' : l.level === 'warn' ? 'warn' : 'info';
        return '<div class="li"><span class="tm">' + U.esc(l.time) + '</span>' +
          '<span class="lv ' + lv + '">' + (lv === 'error' ? '异常' : lv === 'warn' ? '提醒' : '信息') + '</span>' +
          '<span class="tx">' + U.esc(l.text) + '</span></div>';
      }).join('') + '</div></div></div>' +
      '</div>');

    html.push('</div>');
    return html.join('');
  }

  function kpi(label, val, sub, ico, color) {
    return '<div class="card kpi"><div class="k-top"><span class="k-ico" style="color:' + color + '">' + ico + '</span>' + label + '</div>' +
      '<div class="k-val">' + val + '<small>条</small></div><div class="k-sub">' + sub + '</div></div>';
  }

  function tick() {
    lastRefresh = U.nowTime();
    var run = running();
    run.forEach(function (o) {
      var slot = DB.slot(o.slotId);
      var add = Math.round((slot ? slot.daily : 5000) * (0.02 + Math.random() * 0.03));
      exposure[o.id] = (exposure[o.id] || expOf(o)) + add;
      var el = document.querySelector('[data-exposure="' + o.id + '"]');
      if (el) el.textContent = exposure[o.id].toLocaleString('zh-CN');
    });
    var last = document.getElementById('mon-last');
    if (last) last.textContent = lastRefresh;

    if (beats.length < 30) {
      beats.unshift({ time: U.nowStamp(), level: 'info', text: '采集心跳正常 · 在投 ' + run.length + ' 条 · 告警 ' + SCH.alerts().length + ' 条' });
    }
    APP.render();
  }

  function start() {
    stop();
    timer = setInterval(tick, freq);
    APP.render();
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
  }
  function setFreq(v) {
    freq = Number(v);
    if (timer) start();
  }
  function isRunning() { return !!timer; }

  function mount() {
    var root = document.getElementById('view');
    if (!root) return;

    var tog = document.getElementById('mon-toggle');
    if (tog) tog.addEventListener('click', function () { timer ? (stop(), APP.render()) : start(); });

    var sel = document.getElementById('mon-freq');
    if (sel) sel.addEventListener('change', function () { setFreq(sel.value); });

    root.querySelectorAll('[data-mon]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-mon');
        var oid = b.getAttribute('data-order');
        if (act === 'extend') {
          var o = DB.orders.find(function (x) { return x.id === oid; });
          if (!o) return;
          APP.openOrder({ slotId: o.slotId, start: U.addDays(o.end, 1), days: U.diffDays(o.start, o.end) + 1, title: o.adTitle, client: o.client });
        } else if (act === 'end') {
          DB.patchOrder(oid, { status: 'ended' });
          DB.log('warn', '人工下架投放单 ' + oid);
          APP.toast('已下架该投放单', 'ok');
          APP.render();
        } else if (act === 'handle') {
          var code = b.getAttribute('data-code');
          if (code === 'EXPIRED') {
            DB.patchOrder(oid, { status: 'ended' });
            DB.log('warn', '过期投放单 ' + oid + ' 已自动下架');
            APP.toast('已结束过期投放单', 'ok');
            APP.render();
          } else {
            var ord = DB.orders.find(function (x) { return x.id === oid; });
            if (ord) APP.openOrder({ slotId: ord.slotId, start: U.addDays(ord.end, 1), days: 15, title: ord.adTitle, client: ord.client });
          }
        } else if (act === 'idle') {
          APP.go('#/schedule?slot=' + b.getAttribute('data-slot'));
        }
      });
    });

    if (!timer) start();
  }

  return { view: view, mount: mount, start: start, stop: stop, isRunning: isRunning, stats: stats };
})();