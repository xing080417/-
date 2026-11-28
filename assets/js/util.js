/* ============================================================
 *  util.js  —— 公共工具函数（无依赖，file:// 直接可用）
 *  日期统一使用 'YYYY-MM-DD' 字符串，字典序即时间序
 * ============================================================ */
window.U = (function () {
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function parse(s) {
    var p = String(s).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  function fmt(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function today() {
    var d = new Date();
    return fmt(new Date(d.getFullYear(), d.getMonth(), d.getDate()));
  }
  function addDays(s, n) {
    var d = parse(s);
    d.setDate(d.getDate() + n);
    return fmt(d);
  }
  /* b - a，单位天 */
  function diffDays(a, b) {
    return Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);
  }
  function clampDate(s) { return s; }
  function inRange(day, start, end) { return day >= start && day <= end; }
  function eachDay(start, end) {
    var out = [], cur = start, guard = 0;
    while (cur <= end && guard < 3000) { out.push(cur); cur = addDays(cur, 1); guard++; }
    return out;
  }
  function startOfMonth(s) {
    var d = parse(s);
    return fmt(new Date(d.getFullYear(), d.getMonth(), 1));
  }
  function addMonths(s, n) {
    var d = parse(s);
    return fmt(new Date(d.getFullYear(), d.getMonth() + n, 1));
  }
  function daysInMonth(s) {
    var d = parse(s);
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  }
  function monthLabel(s) {
    var d = parse(s);
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月';
  }
  /* 周一为一周第一天，返回该月日历矩阵（含前后补位，null 表示非本月） */
  function monthMatrix(monthStart) {
    var first = parse(monthStart);
    var offset = (first.getDay() + 6) % 7; // 周一=0
    var cells = [], i;
    for (i = 0; i < offset; i++) cells.push(null);
    var n = daysInMonth(monthStart);
    for (i = 1; i <= n; i++) {
      cells.push(monthStart.slice(0, 8) + pad(i));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }
  function weekdayCN(s) {
    return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][parse(s).getDay()];
  }
  function money(n) {
    if (n === null || n === undefined || isNaN(n)) return '-';
    return '¥' + Number(n).toLocaleString('zh-CN');
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid(prefix) {
    return (prefix || 'ID') + Date.now().toString(36).slice(-5) + Math.floor(Math.random() * 90 + 10);
  }
  /* 百分比（0–100，保留整数） */
  function pct(a, b) {
    if (!b) return 0;
    return Math.max(0, Math.min(100, Math.round((a / b) * 100)));
  }
  function nowTime() {
    var d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function nowStamp() {
    var d = new Date();
    return fmt(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  return {
    pad: pad, parse: parse, fmt: fmt, today: today, addDays: addDays, diffDays: diffDays,
    inRange: inRange, eachDay: eachDay, startOfMonth: startOfMonth, addMonths: addMonths,
    daysInMonth: daysInMonth, monthLabel: monthLabel, monthMatrix: monthMatrix,
    weekdayCN: weekdayCN, money: money, esc: esc, uid: uid, pct: pct,
    nowTime: nowTime, nowStamp: nowStamp
  };
})();