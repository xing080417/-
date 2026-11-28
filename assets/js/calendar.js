/* ============================================================
 *  calendar.js —— 排期日历
 *  以"广告位 × 日"为最小单位展示占用 / 释放 / 空闲，
 *  点击任意一天即可查看当天占用方并在该日下单或改期。
 * ============================================================ */
window.CALV = (function () {
  var st = { slotId: 'S01', month: null, day: null };

  function ensure() {
    if (!st.month) st.month = U.startOfMonth(U.today());
    if (!st.day) st.day = U.today();
  }

  function dayInfo(ivs, day) {
    var t = U.today();
    for (var i = 0; i < ivs.length; i++) {
      if (day >= ivs[i].start && day <= ivs[i].end) {
        return { type: day < t ? 'pastbusy' : 'busy', iv: ivs[i] };
      }
    }
    for (var j = 0; j < ivs.length; j++) {
      if (U.addDays(ivs[j].end, 1) === day) return { type: 'release', iv: ivs[j] };
    }
    return { type: day < t ? 'past' : 'free' };
  }

  function view() {
    ensure();
    var slot = DB.slot(st.slotId);
    var ivs = SCH.busyIntervals(st.slotId);
    var cells = U.monthMatrix(st.month);
    var t = U.today();

    var monthStart = st.month, monthEnd = U.addDays(U.addMonths(st.month, 1), -1);
    var totalDays = U.daysInMonth(st.month);
    var busyDays = 0, releaseDays = 0;
    U.eachDay(monthStart, monthEnd).forEach(function (d) {
      var info = dayInfo(ivs, d);
      if (info.type === 'busy' || info.type === 'pastbusy') busyDays++;
      if (info.type === 'release') releaseDays++;
    });
    var freeDays = Math.max(0, totalDays - busyDays);

    var html = [];
    html.push('<div class="page-hd"><h2>排期日历</h2>' +
      '<p>选择广告位查看每日占用情况，点击日期可直接下单或改期</p><div class="sp">' +
      '<button class="btn sm" data-cal="prev">‹ 上个月</button>' +
      '<button class="btn sm" data-cal="today">回到今天</button>' +
      '<button class="btn sm" data-cal="next">下个月 ›</button></div></div>');

    html.push('<div class="grid g-2-1">');

    /* 左：日历 */
    html.push('<div class="card"><div class="card-hd">' +
      '<h3>' + U.monthLabel(st.month) + '</h3>' +
      '<span class="hint" id="cal-slot-name">' + U.esc(slot.name) + '</span>' +
      '<div class="sp"><select id="cal-slot" class="btn" style="padding:5px 8px">' +
      DB.slots.map(function (s) {
        return '<option value="' + s.id + '"' + (s.id === st.slotId ? ' selected' : '') + '>' +
          U.esc(s.name) + '（' + U.esc(s.type) + '）</option>';
      }).join('') + '</select></div></div>');

    html.push('<div class="card-bd"><div class="cal">');
    ['一', '二', '三', '四', '五', '六', '日'].forEach(function (w) {
      html.push('<div class="wd">周' + w + '</div>');
    });

    cells.forEach(function (d) {
      if (!d) { html.push('<div class="day out"></div>'); return; }
      var info = dayInfo(ivs, d);
      var cls = ['day'];
      if (d === t) cls.push('today');
      if (info.type === 'busy') cls.push('busy');
      if (info.type === 'pastbusy') cls.push('busy');
      if (info.type === 'release') cls.push('release');
      if (d === st.day) cls.push('sel');
      var tag = '', mark = '';
      if (info.type === 'busy' || info.type === 'pastbusy') {
        tag = '占用中 · ' + U.esc((info.iv.orders[0].adTitle || '').slice(0, 8));
        mark = '<span class="mark" style="background:#fee2e2;color:#b91c1c">占</span>';
      } else if (info.type === 'release') {
        tag = '释放 · 可投放';
        mark = '<span class="mark" style="background:#dcfce7;color:#15803d">放</span>';
      } else if (info.type === 'past') {
        tag = '已过期';
      } else {
        tag = '空闲';
      }
      html.push('<div class="' + cls.join(' ') + '" data-cal-day="' + d + '"' +
        (d === st.day ? ' style="outline:2px solid #2563eb;outline-offset:-2px"' : '') + '>' +
        '<div class="d">' + Number(d.slice(8)) + '</div>' +
        '<div class="tag">' + tag + '</div>' + mark + '</div>');
    });
    html.push('</div>');

    html.push('<div style="display:flex;gap:16px;margin-top:14px" class="legend">' +
      '<span><i style="background:#fee2e2;border:1px solid #fecaca"></i>已占用 ' + busyDays + ' 天</span>' +
      '<span><i style="background:#dcfce7;border:1px solid #bbf7d0"></i>释放日 ' + releaseDays + ' 天</span>' +
      '<span><i style="background:#f3f6fc;border:1px solid #e6eaf2"></i>空闲 ' + freeDays + ' 天</span>' +
      '<span>本月利用率 <b>' + U.pct(busyDays, totalDays) + '%</b></span>' +
      '</div></div></div>');

    /* 右：当日详情 */
    html.push('<div class="card" id="cal-detail">' + detailHtml() + '</div>');
    html.push('</div>');

    return html.join('');
  }

  function detailHtml() {
    ensure();
    var day = st.day;
    var ivs = SCH.busyIntervals(st.slotId);
    var info = dayInfo(ivs, day);
    var slot = DB.slot(st.slotId);
    var sum = SCH.slotSummary(st.slotId, day);
    var head = '<div class="card-hd"><h3>' + day + ' ' + U.weekdayCN(day) + '</h3>' +
      '<span class="hint">' + U.esc(slot.name) + '</span></div>';

    if (info.type === 'busy' || info.type === 'pastbusy') {
      var o = info.iv.orders[0];
      return head + '<div class="card-bd">' +
        '<div class="note danger"><span class="ico">!</span><div>该日已被占用，无法投放。</div></div>' +
        '<div class="li-row" style="margin-top:8px"><div><div class="t">' + U.esc(o.adTitle) + '</div>' +
        '<div class="d">广告主：' + U.esc(o.client) + ' · 状态：' + statusText(o.status) + '</div>' +
        '<div class="d">占用区间：' + o.start + ' → ' + o.end + '</div></div></div>' +
        '<div class="note ok" style="margin-top:10px"><span class="ico">→</span><div>' +
        '释放日期：<b>' + U.addDays(o.end, 1) + '</b>；若从 ' + day + ' 开始投放，需等待 <b>' +
        (U.diffDays(day, U.addDays(o.end, 1))) + ' 天</b>。' +
        '</div></div>' +
        '<div style="display:flex;gap:8px;margin-top:14px">' +
        '<button class="btn primary" data-cal-act="order" data-start="' + U.addDays(o.end, 1) + '">从释放日开始投放</button>' +
        '<button class="btn" data-cal-act="alt">找替代广告位</button>' +
        '</div></div>';
    }

    return head + '<div class="card-bd">' +
      '<div class="note ok"><span class="ico">✓</span><div>该日<span class="badge ok" style="margin:0 3px">空闲</span>可直接投放。</div></div>' +
      (sum.nextBooked ? '<div class="note info" style="margin-top:10px"><span class="ico">i</span><div>下一笔预定开始于 <b>' + sum.nextBooked +
        '</b>，建议在此之前完成排期。</div></div>' : '') +
      '<div style="display:flex;gap:8px;margin-top:14px">' +
      '<button class="btn primary" data-cal-act="order" data-start="' + day + '">在该日开始投放</button>' +
      '<button class="btn" data-cal-act="schedule">进入智能排期</button>' +
      '</div></div>';
  }

  function statusText(s) {
    return { active: '投放中', pending: '待上线', waiting: '排队中', ended: '已结束' }[s] || s;
  }

  function mount() {
    var root = document.getElementById('view');
    if (!root) return;

    root.querySelectorAll('[data-cal]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-cal');
        if (k === 'prev') st.month = U.addMonths(st.month, -1);
        if (k === 'next') st.month = U.addMonths(st.month, 1);
        if (k === 'today') { st.month = U.startOfMonth(U.today()); st.day = U.today(); }
        APP.render();
      });
    });

    var sel = document.getElementById('cal-slot');
    if (sel) sel.addEventListener('change', function () { st.slotId = sel.value; APP.render(); });

    root.querySelectorAll('[data-cal-day]').forEach(function (c) {
      c.addEventListener('click', function () {
        st.day = c.getAttribute('data-cal-day');
        if (U.startOfMonth(st.day) !== st.month) st.month = U.startOfMonth(st.day);
        APP.render();
      });
    });

    root.querySelectorAll('[data-cal-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-cal-act');
        if (k === 'order') {
          APP.openOrder({ slotId: st.slotId, start: b.getAttribute('data-start'), days: 15 });
        } else if (k === 'schedule') {
          APP.go('#/schedule?slot=' + st.slotId + '&start=' + st.day + '&days=15');
        } else if (k === 'alt') {
          APP.go('#/schedule?slot=' + st.slotId + '&start=' + st.day + '&days=15');
        }
      });
    });
  }

  function setSlot(id, day) {
    if (id) st.slotId = id;
    if (day) { st.day = day; st.month = U.startOfMonth(day); }
  }

  return { view: view, mount: mount, setSlot: setSlot };
})();