/* ============================================================
 *  schedule.js —— 排期引擎（本系统的核心算法）
 *
 *  解决的问题：广告位是"独占资源"，用户想要的档期不一定空闲。
 *  因此每次查询都要回答四个问题：
 *    1) 这段档期能不能投？冲突在哪几段？
 *    2) 如果被占用，占用方是谁、占用到哪天、哪天释放？
 *    3) 我要等多久才能投？最早可开始日期是哪天？
 *    4) 不想等的话，有哪些替代广告位？各自要等多久？
 * ============================================================ */
window.SCH = (function () {

  var BLOCKING = { active: 1, pending: 1, waiting: 1 };   // 占用档期的状态
  var HORIZON = 365;                                       // 向后搜索 365 天

  /* ---------- 基础：某广告位所有占用区间（已合并） ---------- */
  function busyIntervals(slotId, excludeId) {
    var list = DB.ordersOf(slotId)
      .filter(function (o) {
        return BLOCKING[o.status] && o.id !== excludeId;
      })
      .map(function (o) { return { start: o.start, end: o.end, order: o }; })
      .sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });

    var merged = [];
    list.forEach(function (iv) {
      var last = merged[merged.length - 1];
      if (last && iv.start <= U.addDays(last.end, 1)) {
        if (iv.end > last.end) last.end = iv.end;
        last.orders.push(iv.order);
      } else {
        merged.push({ start: iv.start, end: iv.end, orders: [iv.order] });
      }
    });
    return merged;
  }

  /* ---------- 某天该广告位被谁占着 ---------- */
  function occupyingOrder(slotId, day) {
    var hit = null;
    DB.ordersOf(slotId).some(function (o) {
      if (BLOCKING[o.status] && day >= o.start && day <= o.end) { hit = o; return true; }
      return false;
    });
    return hit;
  }

  /* ---------- 广告位当前概览（列表 / 地图 / 面板共用） ---------- */
  function slotSummary(slotId, day) {
    day = day || U.today();
    var ivs = busyIntervals(slotId);
    var cur = null;
    ivs.forEach(function (iv) {
      if (day >= iv.start && day <= iv.end) cur = iv;
    });

    if (cur) {
      var isFuture = cur.start > day;
      return {
        state: isFuture ? 'reserved' : 'busy',
        label: isFuture ? '已预定' : '占用中',
        since: cur.start,
        until: cur.end,
        releaseDate: U.addDays(cur.end, 1),          // 释放（可再次投放）的第一天
        waitDays: U.diffDays(day, U.addDays(cur.end, 1)),
        order: cur.orders[0],
        orders: cur.orders
      };
    }

    /* 空闲：找出下一段已被预定的时间，方便提示"抓紧投" */
    var next = ivs.filter(function (iv) { return iv.start > day; })
      .sort(function (a, b) { return a.start < b.start ? -1 : 1; })[0];

    return {
      state: 'free',
      label: '空闲',
      since: null,
      until: null,
      releaseDate: day,
      waitDays: 0,
      nextBooked: next ? next.start : null,
      order: null,
      orders: []
    };
  }

  /* ---------- 空闲窗口 ---------- */
  function freeWindows(slotId, from, to) {
    var ivs = busyIntervals(slotId).filter(function (iv) { return !(iv.end < from || iv.start > to); });
    var windows = [], cur = from;
    ivs.forEach(function (iv) {
      if (iv.start > cur) windows.push({ start: cur, end: U.addDays(iv.start, -1) });
      if (U.addDays(iv.end, 1) > cur) cur = U.addDays(iv.end, 1);
    });
    if (cur <= to) windows.push({ start: cur, end: to });
    return windows.filter(function (w) { return w.start <= w.end; });
  }

  /* ---------- 核心：评估"这个广告位 + 这段档期" ---------- */
  function evaluate(slotId, start, end) {
    var total = U.diffDays(start, end) + 1;
    if (!slotId) return { ok: false, reason: '请选择广告位' };
    if (total <= 0) return { ok: false, reason: '结束日期必须晚于开始日期' };

    var ivs = busyIntervals(slotId);
    var conflicts = [];
    var busyDays = 0;

    ivs.forEach(function (iv) {
      if (iv.end < start || iv.start > end) return;
      var s = iv.start > start ? iv.start : start;
      var e = iv.end < end ? iv.end : end;
      busyDays += U.diffDays(s, e) + 1;
      conflicts.push({
        start: s, end: e, order: iv.orders[0],
        releaseDate: U.addDays(iv.end, 1),
        conflictDays: U.diffDays(s, e) + 1
      });
    });

    var freeDays = Math.max(0, total - busyDays);
    var status = conflicts.length === 0 ? 'free' : (freeDays === 0 ? 'busy' : 'partial');

    /* 最早可开始：从 start 往后找第一个 ≥ total 天的空窗 */
    var earliest = null;
    var gaps = freeWindows(slotId, start, U.addDays(start, HORIZON));
    for (var i = 0; i < gaps.length; i++) {
      if (U.diffDays(gaps[i].start, gaps[i].end) + 1 >= total) {
        earliest = {
          start: gaps[i].start,
          end: U.addDays(gaps[i].start, total - 1),
          waitDays: U.diffDays(start, gaps[i].start)
        };
        break;
      }
    }

    /* 当前占用情况 */
    var cur = slotSummary(slotId, start);

    /* 每段冲突的"释放日"去重，用于展示 */
    var releases = [];
    conflicts.forEach(function (c) {
      if (releases.indexOf(c.releaseDate) === -1) releases.push(c.releaseDate);
    });

    return {
      ok: true,
      slotId: slotId,
      start: start,
      end: end,
      totalDays: total,
      status: status,                     // free / partial / busy
      statusLabel: status === 'free' ? '档期可用' : status === 'partial' ? '部分冲突' : '档期已满',
      conflicts: conflicts,
      busyDays: busyDays,
      freeDays: freeDays,
      coverage: U.pct(busyDays, total),
      earliest: earliest,                 // null 表示一年内都排不下
      releaseDates: releases,
      current: cur,
      windows: freeWindows(slotId, start, end)
    };
  }

  /* ---------- 推荐替代广告位 ---------- */
  function recommend(baseSlotId, start, end, opts) {
    opts = opts || {};
    var base = DB.slot(baseSlotId);
    var rows = [];

    DB.slots.forEach(function (s) {
      if (s.id === baseSlotId) return;
      var ev = evaluate(s.id, start, end);
      if (!ev.ok) return;
      if (!ev.earliest) return;                       // 一年内排不进，不考虑

      var sameRoute = base && s.routeId === base.routeId;
      var sameType = base && s.type === base.type;

      /* 排序分：等待天数为主，同线路 / 同类型加分 */
      var score = ev.earliest.waitDays * 10 - (sameRoute ? 6 : 0) - (sameType ? 3 : 0);
      rows.push({
        slot: s,
        route: DB.route(s.routeId),
        eval: ev,
        sameRoute: sameRoute,
        sameType: sameType,
        waitDays: ev.earliest.waitDays,
        firstStart: ev.earliest.start,
        score: score,
        days: ev.totalDays,
        cost: s.price * ev.totalDays
      });
    });

    rows.sort(function (a, b) { return a.score - b.score; });

    if (opts.sameRouteOnly) rows = rows.filter(function (r) { return r.sameRoute; });
    if (opts.maxDays !== undefined) rows = rows.filter(function (r) { return r.waitDays <= opts.maxDays; });

    return rows.slice(0, opts.limit || 5);
  }

  /* ---------- 甘特条：未来 N 天的占用 / 空闲分段 ---------- */
  function gantt(slotId, from, days) {
    var to = U.addDays(from, days - 1);
    var ivs = busyIntervals(slotId).filter(function (iv) { return !(iv.end < from || iv.start > to); });
    var segs = [], cur = from;
    ivs.forEach(function (iv) {
      var s = iv.start < from ? from : iv.start;
      var e = iv.end > to ? to : iv.end;
      if (s > cur) segs.push({ type: 'free', start: cur, end: U.addDays(s, -1) });
      segs.push({ type: 'busy', start: s, end: e, order: iv.orders[0] });
      cur = U.addDays(e, 1);
    });
    if (cur <= to) segs.push({ type: 'free', start: cur, end: to });

    return segs.map(function (sg) {
      return {
        type: sg.type,
        start: sg.start,
        end: sg.end,
        order: sg.order || null,
        left: (U.diffDays(from, sg.start) / days) * 100,
        width: ((U.diffDays(sg.start, sg.end) + 1) / days) * 100
      };
    });
  }

  /* ---------- 一个广告位最近一次"空闲了多久"（用于空置预警） ---------- */
  function idleDays(slotId, day) {
    day = day || U.today();
    var last = null;
    DB.ordersOf(slotId).forEach(function (o) {
      if (o.end < day && (!last || o.end > last)) last = o.end;
    });
    var summary = slotSummary(slotId, day);
    if (summary.state !== 'free') return 0;
    return last ? U.diffDays(last, day) : 999;
  }

  /* ---------- 监控告警 ---------- */
  function alerts() {
    var t = U.today();
    var out = [];

    DB.orders.forEach(function (o) {
      var slot = DB.slot(o.slotId);
      var slotName = slot ? slot.name : o.slotId;

      if (o.status === 'active' && o.end < t) {
        out.push({ level: 'error', code: 'EXPIRED', title: '已过期未下架', slotId: o.slotId,
          text: slotName + ' 的《' + o.adTitle + '》已于 ' + o.end + ' 到期，但仍为「投放中」，请下架或续投。',
          orderId: o.id });
      } else if (o.status === 'active' && U.diffDays(t, o.end) <= 3) {
        out.push({ level: 'warn', code: 'ENDING', title: '即将到期', slotId: o.slotId,
          text: slotName + ' 的《' + o.adTitle + '》还有 ' + (U.diffDays(t, o.end) + 1) + ' 天到期（' + o.end + '），可提前安排续投。',
          orderId: o.id });
      } else if (o.status === 'pending' && o.start > t && U.diffDays(t, o.start) <= 2) {
        out.push({ level: 'info', code: 'STARTING', title: '即将上线', slotId: o.slotId,
          text: slotName + ' 的《' + o.adTitle + '》将于 ' + o.start + ' 开始投放。',
          orderId: o.id });
      }
    });

    DB.slots.forEach(function (s) {
      if (idleDays(s.id, t) >= 7) {
        out.push({ level: 'warn', code: 'IDLE', title: '资源空置', slotId: s.id,
          text: s.name + ' 已空闲 ' + (idleDays(s.id, t) > 365 ? '较长时间' : idleDays(s.id, t) + ' 天') + '，建议调价或打包销售。',
          orderId: null });
      }
    });

    var waiting = DB.orders.filter(function (o) { return o.status === 'waiting'; });
    if (waiting.length) {
      out.push({ level: 'info', code: 'QUEUE', title: '排队待处理', slotId: null,
        text: '当前有 ' + waiting.length + ' 条投放申请在排队等待档期，请及时确认或改期。', orderId: null });
    }

    var rank = { error: 0, warn: 1, info: 2 };
    out.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
    return out;
  }

  return {
    busyIntervals: busyIntervals,
    occupyingOrder: occupyingOrder,
    slotSummary: slotSummary,
    freeWindows: freeWindows,
    evaluate: evaluate,
    recommend: recommend,
    gantt: gantt,
    idleDays: idleDays,
    alerts: alerts
  };
})();