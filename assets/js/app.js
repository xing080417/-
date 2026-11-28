/* ============================================================
 *  app.js —— 路由、页面渲染、弹窗与全局交互
 *  路由：#/dashboard  #/map  #/schedule  #/calendar  #/monitor  #/orders
 * ============================================================ */
window.APP = (function () {
  /* 页面标题优先取自 content.js，改文案去那个文件 */
  var TITLES = (window.CONTENT && CONTENT.titles) ? CONTENT.titles : {
    dashboard: '数据概览', plan: '智能投放方案', map: '广告位地图', schedule: '智能排期',
    calendar: '排期日历', monitor: '投放监控', orders: '投放单管理', custom: '自定义站点'
  };
  var current = 'dashboard';
  var sched = null;          // 排期页当前查询状态
  var orderFilter = 'all';

  /* ---------------- 基础 ---------------- */
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('?');
    var name = parts[0] || 'dashboard';
    var query = {};
    if (parts[1]) {
      parts[1].split('&').forEach(function (kv) {
        if (!kv) return;
        var p = kv.split('=');
        query[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    }
    return { name: TITLES[name] ? name : 'dashboard', query: query };
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function toast(msg, type) {
    var root = document.getElementById('toast-root');
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.innerHTML = '<span>' + (type === 'ok' ? '✓' : type === 'err' ? '!' : 'i') + '</span><span>' + U.esc(msg) + '</span>';
    root.appendChild(el);
    setTimeout(function () { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; }, 2600);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
  }

  function statusBadge(s) {
    var map = {
      active: ['ok', '投放中'], pending: ['warn', '待上线'],
      waiting: ['info', '排队中'], ended: ['gray', '已结束']
    };
    var m = map[s] || ['gray', s];
    return '<span class="badge ' + m[0] + '"><span class="dot"></span>' + m[1] + '</span>';
  }

  /* ---------------- 渲染入口 ---------------- */
  function render() {
    var r = parseHash();
    var prev = current;
    if (current === 'monitor' && r.name !== 'monitor') MON.stop();
    current = r.name;

    var html = VIEWS[r.name](r.query);
    var view = document.getElementById('view');
    view.innerHTML = html;

    document.getElementById('crumb').innerHTML = '<b>' + TITLES[r.name] + '</b>';
    if (window.I18N) I18N.translate(document.getElementById('crumb'));

    Array.prototype.forEach.call(document.querySelectorAll('#nav a, #mobile-nav a'), function (a) {
      a.classList.toggle('on', a.getAttribute('data-route') === r.name);
    });

    var alerts = SCH.alerts().filter(function (a) { return a.level !== 'info'; }).length;
    var num = document.getElementById('nav-alert-count');
    if (alerts) { num.hidden = false; num.textContent = alerts; } else { num.hidden = true; }

    var mnt = MOUNTS[r.name];
    if (mnt) mnt(r.query);

    /* 应用站点配置（导航文字 / 布局类名）并做界面翻译 */
    if (window.CFG) CFG.apply();
    if (window.I18N) I18N.translate(view);

    if (prev !== r.name) window.scrollTo({ top: 0 });
  }

  /* ============================================================
   *  数据概览
   * ============================================================ */
  function viewDashboard() {
    var t = U.today();
    var sums = DB.slots.map(function (s) { return SCH.slotSummary(s.id, t); });
    var free = sums.filter(function (x) { return x.state === 'free'; }).length;
    var busy = sums.length - free;

    var waits = DB.slots.map(function (s) {
      var ev = SCH.evaluate(s.id, t, U.addDays(t, 13));
      return ev.ok && ev.earliest ? ev.earliest.waitDays : 99;
    });
    var avgWait = Math.round(waits.reduce(function (a, b) { return a + b; }, 0) / waits.length);

    var releasing = DB.slots.map(function (s) {
      var sum = SCH.slotSummary(s.id, t);
      return { slot: s, sum: sum };
    }).filter(function (x) { return x.sum.state !== 'free'; })
      .sort(function (a, b) { return a.sum.releaseDate < b.sum.releaseDate ? -1 : 1; })
      .slice(0, 6);

    var alerts = SCH.alerts();

    var html = [];
    html.push('<div class="page-hd"><h2>数据概览</h2>' +
      '<p>今天 ' + t + ' ' + U.weekdayCN(t) + ' · 共 ' + DB.slots.length + ' 个广告位纳入排期</p>' +
      '<div class="sp"><button class="btn sm" data-go="#/map">查看地图</button>' +
      '<button class="btn sm" data-go="#/plan">智能方案</button>' +
      '<button class="btn sm primary" data-go="#/schedule">开始排期</button></div></div>');

    html.push('<div class="grid g4" style="margin-bottom:14px">' +
      kpiCard('广告位总数', DB.slots.length, '4 条线路覆盖', '▦', 'var(--primary)') +
      kpiCard('当前空闲', free, '可立即投放', '✓', 'var(--ok)') +
      kpiCard('占用 / 预定', busy, '含待上线档期', '◉', 'var(--warn)') +
      kpiCard('即时投放平均等待', avgWait + ' 天', '按 14 天档期测算', '◷', 'var(--info)') +
      '</div>');

    html.push('<div class="grid g-2-1" style="margin-bottom:14px">' +
      '<div class="card"><div class="card-hd"><h3>广告位分布</h3>' +
      '<span class="hint">点击进入地图查看站点明细</span></div>' +
      '<div class="card-bd"><div data-act="go-map" style="cursor:pointer">' + MAPV.embed() + '</div></div></div>');

    html.push('<div class="card"><div class="card-hd"><h3>即将释放</h3>' +
      '<span class="hint">占用结束后即可排期</span></div><div class="card-bd tight">');
    if (!releasing.length) {
      html.push('<div class="empty">全部广告位当前空闲</div>');
    } else {
      releasing.forEach(function (x) {
        html.push('<div class="li-row"><div><div class="t">' + U.esc(x.slot.name) + '</div>' +
          '<div class="d">' + U.esc(x.slot.type) + ' · ' + U.money(x.slot.price) + '/天</div></div>' +
          '<div class="right"><div class="badge ' + (x.sum.state === 'reserved' ? 'warn' : 'danger') + '">' + x.sum.label + '</div>' +
          '<div class="d">释放 ' + x.sum.releaseDate + '</div>' +
          '<div class="d">还需 <b>' + Math.max(0, x.sum.waitDays) + '</b> 天</div></div></div>');
      });
    }
    html.push('</div></div></div>');

    html.push('<div class="card"><div class="card-hd"><h3>今日提醒</h3>' +
      '<div class="sp"><span class="badge ' + (alerts.length ? 'warn' : 'ok') + '">' + alerts.length + ' 条</span>' +
      '<button class="btn sm" data-go="#/monitor">进入监控</button></div></div>' +
      '<div class="card-bd tight">');
    if (!alerts.length) {
      html.push('<div class="empty">暂无异常，排期运行正常</div>');
    } else {
      alerts.slice(0, 4).forEach(function (a) {
        var cls = a.level === 'error' ? 'danger' : a.level === 'warn' ? 'warn' : 'info';
        html.push('<div class="li-row"><div><div class="t"><span class="badge ' + cls + '">' + U.esc(a.title) + '</span></div>' +
          '<div class="d">' + U.esc(a.text) + '</div></div></div>');
      });
    }
    html.push('</div></div>');

    return html.join('');
  }

  function kpiCard(label, val, sub, ico, color) {
    return '<div class="card kpi"><div class="k-top"><span class="k-ico" style="color:' + color + '">' + ico + '</span>' + label + '</div>' +
      '<div class="k-val">' + val + '</div><div class="k-sub">' + sub + '</div></div>';
  }

  /* ============================================================
   *  智能排期
   * ============================================================ */
  var lastSchedQuery = '';

  function ensureSched(query) {
    if (!sched) sched = { slotId: 'S01', start: U.today(), end: U.addDays(U.today(), 14), ev: null, rec: null };
    var key = query && query.slot ? [query.slot, query.start || '', query.days || ''].join('|') : '';
    if (key && key !== lastSchedQuery && DB.slot(query.slot)) {
      lastSchedQuery = key;
      sched.slotId = query.slot;
      if (query.start) sched.start = query.start;
      if (query.days) sched.end = U.addDays(sched.start, Number(query.days) - 1);
      sched.ev = SCH.evaluate(sched.slotId, sched.start, sched.end);
      sched.rec = SCH.recommend(sched.slotId, sched.start, sched.end, { limit: 5 });
    }
  }

  function viewSchedule(query) {
    ensureSched(query);
    var html = [];
    html.push('<div class="page-hd"><h2>智能排期</h2>' +
      '<p>广告位为独占资源：先查档期，再决定立即投放、等待释放或更换点位</p>' +
      '<div class="sp"><button class="btn sm" data-go="#/calendar">看日历</button></div></div>');

    html.push('<div class="card" style="margin-bottom:14px"><div class="card-bd">' +
      '<div class="steps" style="margin-bottom:14px">' +
      '<div class="st on"><span class="n">1</span>选择广告位</div><i class="line"></i>' +
      '<div class="st ' + (sched.ev ? 'done' : 'on') + '"><span class="n">2</span>查看档期</div><i class="line"></i>' +
      '<div class="st"><span class="n">3</span>填写投放信息</div><i class="line"></i>' +
      '<div class="st"><span class="n">4</span>进入监控</div>' +
      '</div>' +
      schedForm() + '</div></div>');

    html.push('<div id="sched-result">' + (sched.ev ? schedResult(sched.ev, sched.rec) : schedEmpty()) + '</div>');
    return html.join('');
  }

  function schedForm() {
    var slot = DB.slot(sched.slotId);
    var routeSel = DB.routes.map(function (r) {
      return '<option value="' + r.id + '"' + (slot && slot.routeId === r.id ? ' selected' : '') + '>' + U.esc(r.name) + '</option>';
    }).join('');

    var slotSel = DB.slots.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === sched.slotId ? ' selected' : '') + '>' +
        U.esc(s.name) + ' · ' + U.esc(s.type) + ' · ¥' + s.price + '/天</option>';
    }).join('');

    return '<div class="grid" style="grid-template-columns:1.2fr 1fr 1fr 1fr auto;align-items:end;gap:12px">' +
      '<div class="field"><label>线路 / 广告位</label><div style="display:flex;gap:8px">' +
      '<select id="sched-route" style="width:38%">' + routeSel + '</select>' +
      '<select id="sched-slot" style="width:62%">' + slotSel + '</select></div></div>' +
      '<div class="field"><label>投放开始</label><input type="date" id="sched-start" value="' + sched.start + '" /></div>' +
      '<div class="field"><label>投放结束</label><input type="date" id="sched-end" value="' + sched.end + '" /></div>' +
      '<div class="field"><label>快捷时长</label><div class="seg" id="sched-quick">' +
      '<button data-days="7">7 天</button><button data-days="15">15 天</button><button data-days="30">30 天</button></div></div>' +
      '<button class="btn primary" data-act="eval" style="height:36px">查询档期</button>' +
      '</div>';
  }

  function schedEmpty() {
    return '<div class="card"><div class="empty"><span class="big">◷</span>' +
      '选择广告位与投放周期后点击「查询档期」<br/>系统会计算占用情况、释放日期与等待天数</div></div>';
  }

  function schedResult(ev, rec) {
    if (!ev.ok) return '<div class="card"><div class="card-bd"><div class="note danger">' + U.esc(ev.reason) + '</div></div></div>';
    var slot = DB.slot(ev.slotId);
    var cls = ev.status === 'free' ? 'ok' : ev.status === 'partial' ? 'warn' : 'danger';
    var html = [];

    html.push('<div class="grid g-2-1">');

    /* 左：结论 */
    html.push('<div class="card"><div class="card-hd"><h3>' + U.esc(slot.name) + '</h3>' +
      '<span class="hint">' + ev.start + ' → ' + ev.end + '（' + ev.totalDays + ' 天）</span>' +
      '<div class="sp"><span class="badge ' + cls + '"><span class="dot"></span>' + ev.statusLabel + '</span></div></div>');

    html.push('<div class="card-bd">');

    /* 核心指标 */
    var waitDays = ev.earliest ? ev.earliest.waitDays : null;
    html.push('<div class="grid g3" style="gap:10px;margin-bottom:14px">' +
      '<div style="background:#f8fafc;border-radius:10px;padding:11px">' +
      '<div style="font-size:11.5px;color:#64748b">需要等待</div>' +
      '<div style="font-size:22px;font-weight:650;color:' + (waitDays ? '#d97706' : '#0f9d58') + '">' +
      (waitDays === null ? '—' : waitDays === 0 ? '0 天' : waitDays + ' 天') + '</div></div>' +
      '<div style="background:#f8fafc;border-radius:10px;padding:11px">' +
      '<div style="font-size:11.5px;color:#64748b">最早可开始</div>' +
      '<div style="font-size:15px;font-weight:600;margin-top:6px">' + (ev.earliest ? ev.earliest.start : '一年内无空档') + '</div></div>' +
      '<div style="background:#f8fafc;border-radius:10px;padding:11px">' +
      '<div style="font-size:11.5px;color:#64748b">本次档期占用率</div>' +
      '<div style="font-size:15px;font-weight:600;margin-top:6px">' + ev.coverage + '%（' + ev.busyDays + '/' + ev.totalDays + ' 天）</div></div>' +
      '</div>');

    /* 当前占用 */
    if (ev.current.state === 'busy' || ev.current.state === 'reserved') {
      html.push('<div class="note danger" style="margin-bottom:10px"><span class="ico">!</span><div>' +
        '该广告位当前<b>' + ev.current.label + '</b>：' + U.esc(ev.current.order ? ev.current.order.adTitle : '') +
        '（' + U.esc(ev.current.order ? ev.current.order.client : '') + '）<br/>' +
        '占用至 <b>' + ev.current.until + '</b>，<b>' + ev.current.releaseDate + '</b> 起空闲，从现在算还需等待 <b>' +
        ev.current.waitDays + ' 天</b>。' +
        '</div></div>');
    } else {
      html.push('<div class="note ok" style="margin-bottom:10px"><span class="ico">✓</span><div>' +
        '该广告位当前空闲，' + (ev.current.nextBooked ? '下一笔预定开始于 <b>' + ev.current.nextBooked + '</b>。' : '暂无后续预定。') +
        '</div></div>');
    }

    /* 甘特 */
    var from = ev.start, days = Math.max(60, ev.totalDays + 30);
    var segs = SCH.gantt(ev.slotId, from, days);
    html.push('<div class="gantt" id="sched-gantt">' + segs.map(function (g) {
      var cls2 = g.type === 'busy' ? 'seg-busy' : 'seg-free';
      var title = g.type === 'busy'
        ? (g.order ? (g.order.adTitle + ' ' + g.start + '~' + g.end) : '占用 ' + g.start + '~' + g.end)
        : '空闲 ' + g.start + '~' + g.end;
      return '<div class="' + cls2 + '" style="left:' + g.left + '%;width:' + g.width + '%" title="' + U.esc(title) + '"></div>';
    }).join('') + '</div>');
    html.push('<div class="gantt-axis"><span>' + from + '</span><span>+' + Math.round(days / 2) + ' 天</span><span>' + U.addDays(from, days - 1) + '</span></div>');
    html.push('<div class="legend" style="margin-top:8px">' +
      '<span><i style="background:#fca5a5"></i>已被占用</span>' +
      '<span><i style="background:#d1fae5"></i>空闲可投</span>' +
      '<span>条形图覆盖未来 ' + days + ' 天</span></div>');

    /* 冲突明细 */
    if (ev.conflicts.length) {
      html.push('<div style="margin-top:16px"><div style="font-size:12.5px;font-weight:600;margin-bottom:8px">冲突明细</div>');
      html.push('<table class="tbl"><thead><tr><th>冲突区间</th><th>天数</th><th>占用方</th><th>广告主</th><th>释放日</th></tr></thead><tbody>');
      ev.conflicts.forEach(function (c) {
        html.push('<tr><td class="num">' + c.start + ' → ' + c.end + '</td>' +
          '<td class="num">' + c.conflictDays + ' 天</td>' +
          '<td>' + U.esc(c.order.adTitle) + '</td>' +
          '<td>' + U.esc(c.order.client) + '</td>' +
          '<td class="num">' + c.releaseDate + '</td></tr>');
      });
      html.push('</tbody></table></div>');
    }

    /* 操作 */
    html.push('<div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">');
    if (ev.status === 'free') {
      html.push('<button class="btn primary" data-act="order" data-slot="' + ev.slotId + '" data-start="' + ev.start + '" data-end="' + ev.end + '">立即投放这段档期</button>');
    } else if (ev.earliest) {
      html.push('<button class="btn primary" data-act="order" data-slot="' + ev.slotId + '" data-start="' + ev.earliest.start + '" data-end="' + ev.earliest.end + '">改到最早可用日（' + ev.earliest.start + '）</button>');
      html.push('<button class="btn" data-act="order" data-slot="' + ev.slotId + '" data-start="' + ev.start + '" data-end="' + ev.end + '">坚持原档期，加入排队</button>');
    }
    html.push('<button class="btn" data-act="cal" data-slot="' + ev.slotId + '" data-start="' + ev.start + '">在日历中查看</button>');
    html.push('</div>');

    html.push('</div></div>');

    /* 右：推荐替代 */
    html.push('<div class="card"><div class="card-hd"><h3>替代方案</h3>' +
      '<span class="hint">按等待天数排序</span></div><div class="card-bd tight">');
    if (!rec || !rec.length) {
      html.push('<div class="empty">暂无更优替代点位</div>');
    } else {
      rec.forEach(function (r) {
        html.push('<div class="li-row"><div style="min-width:0">' +
          '<div class="t">' + U.esc(r.slot.name) + (r.sameRoute ? ' <span class="badge primary">同线路</span>' : '') + '</div>' +
          '<div class="d">' + U.esc(r.route ? r.route.name : '') + ' · ' + U.esc(r.slot.type) + ' · ¥' + r.slot.price + '/天</div>' +
          '<div class="d">' + (r.waitDays === 0 ? '立即可投' : '等待 ' + r.waitDays + ' 天 · ' + r.firstStart + ' 起') + '</div>' +
          '</div><div class="right">' +
          '<div class="badge ' + (r.waitDays === 0 ? 'ok' : 'warn') + '">' + (r.waitDays === 0 ? '空闲' : '需等 ' + r.waitDays + ' 天') + '</div>' +
          '<div style="margin-top:6px"><button class="btn sm" data-act="switch" data-slot="' + r.slot.id + '">选用</button></div>' +
          '</div></div>');
      });
    }
    html.push('</div></div>');

    html.push('</div>');
    return html.join('');
  }

  function mountSchedule(query) {
    ensureSched(query);
    var routeSel = document.getElementById('sched-route');
    var slotSel = document.getElementById('sched-slot');
    var startEl = document.getElementById('sched-start');
    var endEl = document.getElementById('sched-end');

    function doEval() {
      sched.slotId = slotSel.value;
      sched.start = startEl.value || U.today();
      sched.end = endEl.value || U.addDays(sched.start, 14);
      var ev = SCH.evaluate(sched.slotId, sched.start, sched.end);
      sched.ev = ev;
      sched.rec = ev.ok ? SCH.recommend(sched.slotId, sched.start, sched.end, { limit: 5 }) : [];
      render();
    }

    if (routeSel) {
      routeSel.addEventListener('change', function () {
        var rid = routeSel.value;
        var list = DB.slots.filter(function (s) { return s.routeId === rid; });
        if (list.length) {
          sched.slotId = list[0].id;
          slotSel.innerHTML = DB.slots.map(function (s) {
            return '<option value="' + s.id + '"' + (s.id === sched.slotId ? ' selected' : '') + '>' +
              U.esc(s.name) + ' · ' + U.esc(s.type) + ' · ¥' + s.price + '/天</option>';
          }).join('');
          slotSel.value = sched.slotId;
          doEval();
        }
      });
    }
    if (slotSel) {
      slotSel.addEventListener('change', function () {
        sched.slotId = slotSel.value;
        var s = DB.slot(sched.slotId);
        if (s) routeSel.value = s.routeId;
        doEval();
      });
    }

    document.querySelectorAll('#sched-quick button').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = Number(b.getAttribute('data-days'));
        var s = document.getElementById('sched-start').value || U.today();
        document.getElementById('sched-end').value = U.addDays(s, d - 1);
      });
    });

    var evalBtn = document.querySelector('[data-act="eval"]');
    if (evalBtn && slotSel) evalBtn.addEventListener('click', doEval);
  }

  /* ============================================================
   *  投放单管理
   * ============================================================ */
  function viewOrders() {
    var kw = (orderKw || '').trim().toLowerCase();
    var list = DB.orders.slice().sort(function (a, b) { return a.start < b.start ? 1 : -1; });
    if (orderFilter !== 'all') list = list.filter(function (o) { return o.status === orderFilter; });
    if (kw) {
      list = list.filter(function (o) {
        var s = DB.slot(o.slotId);
        var hay = (o.adTitle + ' ' + o.client + ' ' + o.id + ' ' + (s ? s.name : '')).toLowerCase();
        return hay.indexOf(kw) >= 0;
      });
    }

    var counts = { all: DB.orders.length };
    ['active', 'pending', 'waiting', 'ended'].forEach(function (k) {
      counts[k] = DB.orders.filter(function (o) { return o.status === k; }).length;
    });

    var html = [];
    html.push('<div class="page-hd"><h2>投放单管理</h2>' +
      '<p>查看全部投放记录，支持续投、下架与改期</p><div class="sp">' +
      '<input id="order-kw" class="btn" style="padding:6px 10px;min-width:200px" placeholder="搜索广告标题 / 广告主 / 编号" value="' + U.esc(orderKw || '') + '" />' +
      '<button class="btn sm primary" data-act="new-order">＋ 新建投放</button></div></div>');

    html.push('<div class="card"><div class="card-hd">' +
      '<div class="seg" id="order-filter">' +
      segBtn('all', '全部', counts.all) +
      segBtn('active', '投放中', counts.active) +
      segBtn('pending', '待上线', counts.pending) +
      segBtn('waiting', '排队中', counts.waiting) +
      segBtn('ended', '已结束', counts.ended) +
      '</div><div class="sp"><span class="hint">共 ' + list.length + ' 条</span></div></div>');

    html.push('<div class="card-bd" style="padding:0"><table class="tbl"><thead><tr>' +
      '<th>编号</th><th>广告</th><th>广告位</th><th>档期</th><th>预算</th><th>状态</th><th style="text-align:right">操作</th>' +
      '</tr></thead><tbody>');

    if (!list.length) {
      html.push('<tr><td colspan="7"><div class="empty"><span class="big">☰</span>没有符合条件的投放单</div></td></tr>');
    }

    list.forEach(function (o) {
      var s = DB.slot(o.slotId);
      var days = U.diffDays(o.start, o.end) + 1;
      var extra = '';
      if (o.status === 'waiting' && o.waitUntil) extra = '<div class="sub">预计可投 ' + o.waitUntil + '</div>';
      html.push('<tr>' +
        '<td class="num" style="color:#94a3b8">' + U.esc(o.id) + '</td>' +
        '<td><div style="font-weight:500">' + U.esc(o.adTitle) + '</div><div class="sub">' + U.esc(o.client) + '</div></td>' +
        '<td><div>' + U.esc(s ? s.name : o.slotId) + '</div><div class="sub">' + U.esc(s ? s.type : '') + '</div></td>' +
        '<td class="num"><div>' + o.start + '</div><div class="sub">' + o.end + ' · ' + days + ' 天</div>' + extra + '</td>' +
        '<td class="num">' + U.money(o.budget) + '</td>' +
        '<td>' + statusBadge(o.status) + '</td>' +
        '<td><div class="ops" style="justify-content:flex-end">' +
        (o.status === 'ended'
          ? '<button class="btn sm" data-oact="renew" data-id="' + o.id + '">续投</button>' +
            '<button class="btn sm danger" data-oact="del" data-id="' + o.id + '">删除</button>'
          : o.status === 'waiting'
            ? '<button class="btn sm primary" data-oact="apply" data-id="' + o.id + '">按最早可用日改期</button>' +
              '<button class="btn sm danger" data-oact="cancel" data-id="' + o.id + '">取消</button>'
            : '<button class="btn sm" data-oact="renew" data-id="' + o.id + '">续投</button>' +
              '<button class="btn sm" data-oact="cal" data-id="' + o.id + '">看档期</button>' +
              '<button class="btn sm danger" data-oact="cancel" data-id="' + o.id + '">下架</button>') +
        '</div></td></tr>');
    });

    html.push('</tbody></table></div></div>');
    return html.join('');
  }

  function segBtn(key, label, n) {
    return '<button data-filter="' + key + '" class="' + (orderFilter === key ? 'on' : '') + '">' + label +
      ' <span style="opacity:.6">' + n + '</span></button>';
  }

  function mountOrders() {
    var kwEl = document.getElementById('order-kw');
    if (kwEl) {
      kwEl.addEventListener('input', function () {
        orderKw = kwEl.value;
        var pos = kwEl.selectionStart;
        render();
        var el2 = document.getElementById('order-kw');
        if (el2) { el2.focus(); el2.setSelectionRange(pos, pos); }
      });
    }
    document.querySelectorAll('#order-filter button').forEach(function (b) {
      b.addEventListener('click', function () {
        orderFilter = b.getAttribute('data-filter');
        render();
      });
    });
  }

  /* ============================================================
   *  新建投放弹窗
   * ============================================================ */
  function openOrder(prefill) {
    var p = Object.assign({
      slotId: sched ? sched.slotId : 'S01',
      start: U.today(), end: U.addDays(U.today(), 14),
      title: '', client: '', budget: null, days: 0
    }, prefill || {});
    if (p.days) p.end = U.addDays(p.start, p.days - 1);

    var slotOpts = DB.slots.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === p.slotId ? ' selected' : '') + '>' +
        U.esc(s.name) + ' · ' + U.esc(s.type) + ' · ¥' + s.price + '/天</option>';
    }).join('');

    var root = document.getElementById('modal-root');
    root.innerHTML =
      '<div class="mask" id="mo-mask"><div class="modal">' +
      '<div class="m-hd"><h3>新建投放</h3><button class="x" data-close="1">✕</button></div>' +
      '<div class="m-bd">' +
      '<div class="field"><label>广告标题</label><input id="mo-title" placeholder="例如：双十二家电促销" value="' + U.esc(p.title) + '" /></div>' +
      '<div class="field"><label>广告主</label><input id="mo-client" placeholder="例如：苏宁易购" value="' + U.esc(p.client) + '" /></div>' +
      '<div class="field"><label>广告位</label><select id="mo-slot">' + slotOpts + '</select></div>' +
      '<div class="row2">' +
      '<div class="field"><label>开始日期</label><input type="date" id="mo-start" value="' + p.start + '" /></div>' +
      '<div class="field"><label>结束日期</label><input type="date" id="mo-end" value="' + p.end + '" /></div>' +
      '</div>' +
      '<div class="field"><label>预算（元）</label><input type="number" id="mo-budget" min="0" value="' + (p.budget || '') + '" placeholder="按单价 × 天数自动计算" /></div>' +
      '<div id="mo-check"></div>' +
      '<div id="mo-decision"></div>' +
      '</div>' +
      '<div class="m-ft">' +
      '<button class="btn" data-close="1">取消</button>' +
      '<button class="btn primary" id="mo-submit">提交投放</button>' +
      '</div></div></div>';
    if (window.I18N) I18N.translate(root);

    function el(id) { return document.getElementById(id); }

    function currentForm() {
      return {
        slotId: el('mo-slot').value,
        start: el('mo-start').value,
        end: el('mo-end').value,
        title: el('mo-title').value.trim(),
        client: el('mo-client').value.trim(),
        budget: Number(el('mo-budget').value) || 0
      };
    }

    function refreshCheck(autoBudget) {
      var f = currentForm();
      var s = DB.slot(f.slotId);
      var days = U.diffDays(f.start, f.end) + 1;
      var ev = SCH.evaluate(f.slotId, f.start, f.end);

      if (autoBudget && s && days > 0) el('mo-budget').value = s.price * days;

      var box = el('mo-check');
      if (!ev.ok) {
        box.innerHTML = '<div class="note danger">' + U.esc(ev.reason) + '</div>';
        return;
      }
      if (ev.status === 'free') {
        box.innerHTML = '<div class="note ok"><span class="ico">✓</span><div>档期可用：' + days + ' 天，' +
          '预计费用 <b>' + U.money((s ? s.price : 0) * days) + '</b>。</div></div>';
        el('mo-decision').innerHTML = '';
      } else {
        box.innerHTML = '<div class="note warn"><span class="ico">!</span><div>' +
          '该档期有 <b>' + ev.busyDays + ' 天</b> 被占用，' +
          (ev.earliest ? '最早可完整投放的日期为 <b>' + ev.earliest.start + '</b>，需等待 <b>' + ev.earliest.waitDays + ' 天</b>。' : '未来一年内无整段空档。') +
          '</div></div>';
        el('mo-decision').innerHTML = ev.earliest
          ? '<div style="display:flex;gap:8px;margin-top:10px">' +
            '<button class="btn" id="mo-to-earliest">改到最早可用日</button>' +
            '<button class="btn primary" id="mo-queue">加入排队（等待 ' + ev.earliest.waitDays + ' 天）</button>' +
            '</div>'
          : '';
        var be = document.getElementById('mo-to-earliest');
        if (be) be.addEventListener('click', function () {
          el('mo-start').value = ev.earliest.start;
          el('mo-end').value = ev.earliest.end;
          refreshCheck(true);
        });
        var bq = document.getElementById('mo-queue');
        if (bq) bq.addEventListener('click', function () {
          create({ waiting: true, waitUntil: ev.earliest.start });
        });
      }
    }

    function create(opt) {
      var f = currentForm();
      if (!f.title) { toast('请填写广告标题', 'err'); el('mo-title').focus(); return; }
      if (!f.client) { toast('请填写广告主', 'err'); el('mo-client').focus(); return; }
      if (U.diffDays(f.start, f.end) < 0) { toast('结束日期不能早于开始日期', 'err'); return; }

      var days = U.diffDays(f.start, f.end) + 1;
      var status = opt && opt.waiting ? 'waiting' : (f.start <= U.today() ? 'active' : 'pending');
      var order = {
        id: U.uid('O'),
        slotId: f.slotId,
        adTitle: f.title,
        client: f.client,
        start: f.start,
        end: f.end,
        budget: f.budget || (DB.slot(f.slotId).price * days),
        status: status,
        createdAt: U.today(),
        waitUntil: opt && opt.waiting ? opt.waitUntil : null
      };
      DB.addOrder(order);

      var s = DB.slot(f.slotId);
      DB.log('info', '新建投放单 ' + order.id + '：' + s.name + '《' + f.title + '》' + f.start + '~' + f.end +
        (status === 'waiting' ? '（排队中，预计 ' + order.waitUntil + ' 可投）' : ''));

      closeModal();
      toast(status === 'waiting' ? '已加入排队，预计 ' + order.waitUntil + ' 可投放' : '投放单已创建', 'ok');
      go('#/monitor');
    }

    el('mo-submit').addEventListener('click', function () {
      var f = currentForm();
      var ev = SCH.evaluate(f.slotId, f.start, f.end);
      if (!ev.ok) { toast(ev.reason, 'err'); return; }
      if (ev.status !== 'free') {
        var box = el('mo-decision');
        if (!box.innerHTML) refreshCheck(false);
        toast('该档期已被占用，请选择改期或排队', 'warn');
        return;
      }
      create(null);
    });

    ['mo-slot', 'mo-start', 'mo-end'].forEach(function (id) {
      var e2 = el(id);
      if (e2) e2.addEventListener('change', function () { refreshCheck(true); });
    });

    refreshCheck(true);

    Array.prototype.forEach.call(root.querySelectorAll('[data-close]'), function (b) {
      b.addEventListener('click', closeModal);
    });
    el('mo-mask').addEventListener('click', function (e) {
      if (e.target.id === 'mo-mask') closeModal();
    });
  }

  function closeModal() {
    document.getElementById('modal-root').innerHTML = '';
  }

  /* ============================================================
   *  全局事件：导航 / 跳转 / 下单 / 切换点位
   * ============================================================ */
  function bindGlobal() {
    document.getElementById('view').addEventListener('click', function (e) {
      var t = e.target.closest('[data-go]');
      if (t) { go(t.getAttribute('data-go')); return; }

      var gm = e.target.closest('[data-act="go-map"]');
      if (gm) { go('#/map'); return; }

      var ob = e.target.closest('[data-act="order"]');
      if (ob) {
        openOrder({
          slotId: ob.getAttribute('data-slot'),
          start: ob.getAttribute('data-start'),
          end: ob.getAttribute('data-end'),
          days: 0
        });
        return;
      }

      var sw = e.target.closest('[data-act="switch"]');
      if (sw) {
        sched.slotId = sw.getAttribute('data-slot');
        sched.ev = SCH.evaluate(sched.slotId, sched.start, sched.end);
        sched.rec = SCH.recommend(sched.slotId, sched.start, sched.end, { limit: 5 });
        render();
        toast('已切换广告位，档期重新计算', 'ok');
        return;
      }

      var cb = e.target.closest('[data-act="cal"]');
      if (cb) {
        CALV.setSlot(cb.getAttribute('data-slot'), cb.getAttribute('data-start'));
        go('#/calendar');
        return;
      }

      var nb = e.target.closest('[data-act="new-order"]');
      if (nb) { openOrder(null); return; }

      /* 投放单列表操作 */
      var oa = e.target.closest('[data-oact]');
      if (oa) {
        var act = oa.getAttribute('data-oact');
        var id = oa.getAttribute('data-id');
        var o = DB.orders.find(function (x) { return x.id === id; });
        if (!o) return;
        if (act === 'renew') {
          openOrder({ slotId: o.slotId, start: U.addDays(o.end, 1), days: U.diffDays(o.start, o.end) + 1, title: o.adTitle, client: o.client });
        } else if (act === 'cancel') {
          DB.patchOrder(id, { status: 'ended' });
          DB.log('warn', '投放单 ' + id + ' 已下架');
          toast('已下架', 'ok');
          render();
        } else if (act === 'del') {
          DB.removeOrder(id);
          DB.log('info', '删除投放单 ' + id);
          toast('已删除', 'ok');
          render();
        } else if (act === 'cal') {
          CALV.setSlot(o.slotId, o.start);
          go('#/calendar');
        } else if (act === 'apply') {
          var ev2 = SCH.evaluate(o.slotId, o.start, o.end);
          if (ev2.ok && ev2.earliest) {
            DB.patchOrder(id, { start: ev2.earliest.start, end: ev2.earliest.end, status: ev2.earliest.start <= U.today() ? 'active' : 'pending', waitUntil: null });
            DB.log('info', '排队单 ' + id + ' 已改期至 ' + ev2.earliest.start);
            toast('已按最早可用日改期', 'ok');
            render();
          } else {
            toast('暂无可用的完整空档', 'err');
          }
        }
        return;
      }
    });
  }

  /* ============================================================
   *  启动
   * ============================================================ */
  var orderKw = '';

  var VIEWS = {
    dashboard: viewDashboard,
    plan: function () { return PLAN.view(); },
    map: function () { return MAPV.view(); },
    schedule: viewSchedule,
    calendar: function () { return CALV.view(); },
    monitor: function () { return MON.view(); },
    orders: viewOrders,
    custom: function () { return CUSTOM.view(); }
  };

  var MOUNTS = {
    plan: function () { PLAN.mount(); },
    map: function () { MAPV.mount(); },
    schedule: mountSchedule,
    calendar: function () { CALV.mount(); },
    monitor: function () { MON.mount(); },
    orders: mountOrders,
    custom: function () { CUSTOM.mount(); }
  };

  function clock() {
    var d = new Date();
    var el = document.getElementById('clock');
    if (el) el.textContent = U.fmt(d) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()) + ':' + U.pad(d.getSeconds());
  }

  function init() {
    CFG.apply();          // 先套用站点配置（品牌名 / 主色 / 布局），避免首屏闪一下默认样式
    bindGlobal();

    /* 侧边导航直接绑定，避免个别浏览器/内嵌环境不触发 hashchange */
    Array.prototype.forEach.call(document.querySelectorAll('#nav a, #mobile-nav a'), function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        go(a.getAttribute('href'));
      });
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
      if (!window.confirm('将清空本机所有投放单并恢复演示数据，确定继续？')) return;
      DB.reset();
      toast('演示数据已重置', 'ok');
      render();
    });

    document.getElementById('btn-new-order').addEventListener('click', function () { openOrder(null); });

    window.addEventListener('hashchange', function () {
      lastSchedQuery = '';   // 每次路由变化都允许 URL 参数重新生效
      render();
    });
    if (!location.hash) location.hash = '#/dashboard';
    render();
    clock();
    setInterval(clock, 1000);

    if (DB.memoryOnly) {
      document.getElementById('side-mode').textContent = '本地存储不可用（内存模式）';
    }
  }

  return {
    render: render, go: go, toast: toast, openOrder: openOrder, closeModal: closeModal,
    init: init, get current() { return current; }
  };
})();

document.addEventListener('DOMContentLoaded', function () { APP.init(); });

/* 兜底：出现脚本异常时直接显示出来，方便排查而不是白屏 */
window.addEventListener('error', function (e) {
  var v = document.getElementById('view');
  if (v && !v.innerHTML.trim()) {
    v.innerHTML = '<div class="card"><div class="card-bd"><div class="note danger">' +
      '页面脚本出错：' + String(e.message || e.error) + '</div></div></div>';
  }
  if (window.APP && APP.toast) {
    try { APP.toast('操作出错：' + String(e.message || e.error), 'err'); } catch (ignore) {}
  }
});