/* ============================================================
 *  data.js —— 数据层
 *  线路 / 站点 / 广告位 / 投放单 / 排队单 / 事件日志
 *  默认写入 localStorage；若不可用则退化为内存，保证 demo 不崩
 * ============================================================ */
window.DB = (function () {
  var KEY = 'adp_db_v5';   /* 版本号，改了初始数据就递增，避免浏览器旧缓存把旧数据读回来 */

  /* ---------- 站点真实坐标（上海地铁，实际经纬度） ---------- */
  var ROUTES = [
    {
      id: 'M1', name: '上海地铁 1 号线', type: 'metro', color: '#e11d48',
      ridership: 92000, audience: '通勤族 / 学生',
      stations: [
        { name: '上海火车站', lat: 31.2497, lng: 121.4550 },
        { name: '人民广场', lat: 31.2380, lng: 121.4750 },
        { name: '陕西南路', lat: 31.2160, lng: 121.4580 },
        { name: '徐家汇', lat: 31.1950, lng: 121.4360 },
        { name: '上海南站', lat: 31.1540, lng: 121.4300 }
      ]
    },
    {
      id: 'M2', name: '上海地铁 2 号线', type: 'metro', color: '#16a34a',
      ridership: 105000, audience: '商务客流 / 游客',
      stations: [
        { name: '虹桥火车站', lat: 31.1940, lng: 121.3200 },
        { name: '静安寺', lat: 31.2240, lng: 121.4450 },
        { name: '南京东路', lat: 31.2390, lng: 121.4840 },
        { name: '陆家嘴', lat: 31.2400, lng: 121.4990 },
        { name: '世纪大道', lat: 31.2340, lng: 121.5300 }
      ]
    },
    {
      id: 'M10', name: '上海地铁 10 号线', type: 'metro', color: '#7c3aed',
      ridership: 68000, audience: '学生 / 文旅客流',
      stations: [
        { name: '交通大学', lat: 31.2000, lng: 121.4330 },
        { name: '新天地', lat: 31.2190, lng: 121.4750 },
        { name: '豫园', lat: 31.2270, lng: 121.4920 },
        { name: '海伦路', lat: 31.2570, lng: 121.4890 },
        { name: '五角场', lat: 31.2990, lng: 121.5150 }
      ]
    },
    {
      id: 'M11', name: '上海地铁 11 号线', type: 'metro', color: '#d97706',
      ridership: 71000, audience: '通勤 / 亲子',
      stations: [
        { name: '迪士尼', lat: 31.1440, lng: 121.6600 },
        { name: '龙华', lat: 31.1800, lng: 121.4510 },
        { name: '徐家汇', lat: 31.1950, lng: 121.4360 },
        { name: '曹杨路', lat: 31.2430, lng: 121.4090 },
        { name: '嘉定新城', lat: 31.3800, lng: 121.2500 }
      ]
    }
  ];

  /* ---------- 广告位 ---------- */
  var SLOT_SEED = [
    { id: 'S01', name: '上海火车站·站厅灯箱 A', station: '上海火车站', routeId: 'M1', type: '站厅灯箱', price: 180, size: '3.0m × 1.5m', daily: 16000 },
    { id: 'S02', name: '上海火车站·通道贴 B', station: '上海火车站', routeId: 'M1', type: '通道贴', price: 220, size: '2.4m × 1.8m', daily: 14000 },
    { id: 'S03', name: '人民广场·包柱广告', station: '人民广场', routeId: 'M1', type: '包柱', price: 320, size: '直径1.2m × 2.8m', daily: 26000 },
    { id: 'S04', name: '人民广场·站厅灯箱', station: '人民广场', routeId: 'M1', type: '站厅灯箱', price: 260, size: '3.0m × 1.5m', daily: 24000 },
    { id: 'S05', name: '人民广场·LED 大屏', station: '人民广场', routeId: 'M1', type: '电子屏', price: 400, size: '1920×1080', daily: 38000 },
    { id: 'S06', name: '徐家汇·通道贴', station: '徐家汇', routeId: 'M1', type: '通道贴', price: 150, size: '2.4m × 1.8m', daily: 20000 },
    { id: 'S07', name: '陆家嘴·包柱广告', station: '陆家嘴', routeId: 'M2', type: '包柱', price: 300, size: '直径1.2m × 2.8m', daily: 30000 },
    { id: 'S08', name: '南京东路·站厅灯箱', station: '南京东路', routeId: 'M2', type: '站厅灯箱', price: 200, size: '3.0m × 1.5m', daily: 22000 },
    { id: 'S09', name: '静安寺·车厢看板', station: '静安寺', routeId: 'M2', type: '车厢看板', price: 160, size: '60cm × 90cm', daily: 18000 },
    { id: 'S10', name: '五角场·通道贴', station: '五角场', routeId: 'M10', type: '通道贴', price: 170, size: '2.4m × 1.8m', daily: 17000 },
    { id: 'S11', name: '豫园·站厅灯箱', station: '豫园', routeId: 'M10', type: '站厅灯箱', price: 280, size: '3.0m × 1.5m', daily: 21000 },
    { id: 'S12', name: '迪士尼·LED 大屏', station: '迪士尼', routeId: 'M11', type: '电子屏', price: 450, size: '2560×1440', daily: 34000 }
  ];

  /* ---------- 初始投放单（相对今天生成，任何时候打开都有"正在占用"的效果） ---------- */
  function seedOrders() {
    var t = U.today();
    return [
      { id: 'O1001', slotId: 'S01', adTitle: '双十一家电狂欢节', client: '京东电器', start: U.addDays(t, -14), end: U.addDays(t, 11), budget: 12000, status: 'active', createdAt: U.addDays(t, -20) },
      { id: 'O1002', slotId: 'S03', adTitle: '新能源汽车试驾季', client: '蔚来上海体验中心', start: U.addDays(t, -9), end: U.addDays(t, 6), budget: 18000, status: 'active', createdAt: U.addDays(t, -15) },
      { id: 'O1003', slotId: 'S04', adTitle: '秋冬新品奶茶', client: '沪上阿姨', start: U.addDays(t, -25), end: U.addDays(t, 1), budget: 8600, status: 'active', createdAt: U.addDays(t, -28) },
      { id: 'O1004', slotId: 'S05', adTitle: '上海马拉松报名', client: '市体育局', start: U.addDays(t, -6), end: U.addDays(t, 30), budget: 26000, status: 'active', createdAt: U.addDays(t, -10) },
      { id: 'O1005', slotId: 'S07', adTitle: '跨年购房节', client: '陆家嘴集团', start: U.addDays(t, 5), end: U.addDays(t, 35), budget: 32000, status: 'pending', createdAt: U.addDays(t, -3) },
      { id: 'O1006', slotId: 'S09', adTitle: '开学季图书满减', client: '上海图书公司', start: U.addDays(t, -30), end: U.addDays(t, -2), budget: 5200, status: 'active', createdAt: U.addDays(t, -35) },
      { id: 'O1007', slotId: 'S12', adTitle: '迪士尼冬季亲子套票', client: '上海迪士尼度假区', start: U.addDays(t, -12), end: U.addDays(t, 45), budget: 28000, status: 'active', createdAt: U.addDays(t, -16) },
      { id: 'O1008', slotId: 'S11', adTitle: '上海国际车展', client: '国家会展中心', start: U.addDays(t, 8), end: U.addDays(t, 22), budget: 21000, status: 'pending', createdAt: U.addDays(t, -1) },
      { id: 'O1009', slotId: 'S02', adTitle: '中秋月饼礼盒', client: '杏花楼', start: U.addDays(t, -60), end: U.addDays(t, -30), budget: 4800, status: 'ended', createdAt: U.addDays(t, -65) },
      { id: 'O1010', slotId: 'S01', adTitle: '国庆黄金周旅游', client: '中青旅上海分社', start: U.addDays(t, -70), end: U.addDays(t, -40), budget: 9800, status: 'ended', createdAt: U.addDays(t, -75) },
      { id: 'O1011', slotId: 'S08', adTitle: '医保政策宣传', client: '市医保局', start: U.addDays(t, -5), end: U.addDays(t, 25), budget: 15000, status: 'active', createdAt: U.addDays(t, -8) },
      { id: 'O1012', slotId: 'S10', adTitle: '校园音乐节', client: '复旦大学学生会', start: U.addDays(t, 3), end: U.addDays(t, 12), budget: 3600, status: 'pending', createdAt: U.addDays(t, -2) }
    ];
  }

  function seedLogs() {
    return [
      { time: U.nowStamp(), level: 'info', text: '系统初始化完成，已加载 4 条线路 / 12 个广告位' },
      { time: U.nowStamp(), level: 'warn', text: 'S09 投放单 O1006 已到期 2 天，状态仍为「投放中」' }
    ];
  }

  function seed() {
    return { routes: ROUTES, slots: SLOT_SEED, orders: seedOrders(), logs: seedLogs() };
  }

  /* ---------- 持久化 ---------- */
  var memoryOnly = false;
  var state = null;

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && obj.slots && obj.orders && obj.routes) return obj;
      }
    } catch (e) { memoryOnly = true; }
    var fresh = seed();
    save(fresh);
    return fresh;
  }
  function save(obj) {
    state = obj || state;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      memoryOnly = true;
    }
    /* 如果挂了后端（api.js 注入），把整份状态同步到服务器 */
    if (remote && remote.save) {
      try { remote.save(state); } catch (e) {}
    }
  }

  /* ---------- 远程同步挂载点（由 api.js 调用；file:// 打开时不会启用） ---------- */
  var remote = null;
  function useRemote(fns) { remote = fns || null; }
  function replace(obj) {
    if (!obj || !obj.slots || !obj.orders || !obj.routes) return false;
    state = obj;
    if (!state.logs) state.logs = [];
    project();
    return true;
  }

  state = load();

  /* ---------- 投影：经纬度 → SVG 坐标 ---------- */
  function project() {
    var lats = [], lngs = [];
    ROUTES.forEach(function (r) {
      r.stations.forEach(function (s) { lats.push(s.lat); lngs.push(s.lng); });
    });
    var minLat = Math.min.apply(null, lats), maxLat = Math.max.apply(null, lats);
    var minLng = Math.min.apply(null, lngs), maxLng = Math.max.apply(null, lngs);
    var W = 1000, H = 640, padX = 70, padY = 70;
    var spanLat = (maxLat - minLat) || 0.01, spanLng = (maxLng - minLng) || 0.01;
    var scale = Math.min((W - padX * 2) / spanLng, (H - padY * 2) / spanLat);
    var offX = (W - spanLng * scale) / 2, offY = (H - spanLat * scale) / 2;
    function xy(lat, lng) {
      return {
        x: offX + (lng - minLng) * scale,
        y: offY + (maxLat - lat) * scale
      };
    }
    state.routes.forEach(function (r) {
      r.points = r.stations.map(function (s) {
        var p = xy(s.lat, s.lng);
        return { name: s.name, x: p.x, y: p.y, lat: s.lat, lng: s.lng };
      });
    });
  }
  project();

  /* ---------- 查询 API ---------- */
  function slot(id) { return state.slots.find(function (s) { return s.id === id; }) || null; }
  function route(id) { return state.routes.find(function (r) { return r.id === id; }) || null; }
  function ordersOf(slotId) { return state.orders.filter(function (o) { return o.slotId === slotId; }); }
  function activeOrders() {
    var t = U.today();
    return state.orders.filter(function (o) {
      return (o.status === 'active' || o.status === 'pending') && o.end >= t;
    });
  }
  function stationPoint(stationName) {
    var found = null;
    state.routes.some(function (r) {
      return r.points.some(function (p) {
        if (p.name === stationName) { found = p; return true; }
        return false;
      });
    });
    return found;
  }

  /* ---------- 写操作 ---------- */
  function addOrder(o) {
    state.orders.unshift(o);
    save();
    return o;
  }
  function patchOrder(id, patch) {
    var o = state.orders.find(function (x) { return x.id === id; });
    if (!o) return null;
    Object.keys(patch).forEach(function (k) { o[k] = patch[k]; });
    save();
    return o;
  }
  function removeOrder(id) {
    state.orders = state.orders.filter(function (o) { return o.id !== id; });
    save();
  }
  function log(level, text) {
    state.logs.unshift({ time: U.nowStamp(), level: level || 'info', text: text });
    if (state.logs.length > 80) state.logs.length = 80;
    save();
  }
  function reset() {
    state = seed();
    project();
    save();
  }

  return {
    get state() { return state; },
    get routes() { return state.routes; },
    get slots() { return state.slots; },
    get orders() { return state.orders; },
    get logs() { return state.logs; },
    get memoryOnly() { return memoryOnly; },
    slot: slot, route: route, ordersOf: ordersOf, activeOrders: activeOrders,
    stationPoint: stationPoint, addOrder: addOrder, patchOrder: patchOrder,
    removeOrder: removeOrder, log: log, reset: reset, save: save, project: project,
    useRemote: useRemote, replace: replace
  };
})();