/* ============================================================
 *  data.js —— 数据层
 *  线路 / 站点 / 广告位 / 投放单 / 排队单 / 事件日志
 *  默认写入 localStorage；若不可用则退化为内存，保证 demo 不崩
 * ============================================================ */
window.DB = (function () {
  var KEY = 'adp_db_v4';

  /* ---------- 站点真实坐标（湖州） ---------- */
  var ROUTES = [
    {
      id: 'L12', name: '湖州 12 路', type: 'bus', color: '#2563eb',
      ridership: 18200, audience: '通勤族 / 学生',
      stations: [
        { name: '湖州火车站', lat: 30.8620, lng: 120.0370 },
        { name: '浙北大厦', lat: 30.8890, lng: 120.0820 },
        { name: '人民广场', lat: 30.8950, lng: 120.0910 },
        { name: '湖州学院', lat: 30.9060, lng: 120.1250 },
        { name: '东部新城万达', lat: 30.9160, lng: 120.1390 }
      ]
    },
    {
      id: 'L3', name: '湖州 3 路', type: 'bus', color: '#0d9488',
      ridership: 12300, audience: '社区居民',
      stations: [
        { name: '汽车总站', lat: 30.8720, lng: 120.0640 },
        { name: '人民广场', lat: 30.8950, lng: 120.0910 },
        { name: '市图书馆', lat: 30.8990, lng: 120.1080 },
        { name: '湖州学院', lat: 30.9060, lng: 120.1250 }
      ]
    },
    {
      id: 'L29', name: '湖州 29 路', type: 'bus', color: '#d97706',
      ridership: 9600, audience: '游客 / 家庭',
      stations: [
        { name: '太湖度假区', lat: 30.9330, lng: 120.0590 },
        { name: '太湖路', lat: 30.9120, lng: 120.0750 },
        { name: '浙北大厦', lat: 30.8890, lng: 120.0820 },
        { name: '人民广场', lat: 30.8950, lng: 120.0910 }
      ]
    },
    {
      id: 'M1', name: '轨道交通 1 号线（示意）', type: 'metro', color: '#7c3aed',
      ridership: 26400, audience: '全龄段',
      stations: [
        { name: '湖州站', lat: 30.8620, lng: 120.0370 },
        { name: '银泰城', lat: 30.8900, lng: 120.0960 },
        { name: '市民中心', lat: 30.9000, lng: 120.1050 },
        { name: '奥体中心', lat: 30.9250, lng: 120.1180 }
      ]
    }
  ];

  /* ---------- 广告位 ---------- */
  var SLOT_SEED = [
    { id: 'S01', name: '火车站·站台灯箱 A', station: '湖州火车站', routeId: 'L12', type: '站台灯箱', price: 180, size: '3.0m × 1.5m', daily: 8000 },
    { id: 'S02', name: '火车站·候车亭 B', station: '湖州火车站', routeId: 'L12', type: '候车亭', price: 220, size: '2.4m × 1.8m', daily: 7200 },
    { id: 'S03', name: '浙北大厦·车身广告', station: '浙北大厦', routeId: 'L12', type: '车身广告', price: 320, size: '整车包覆', daily: 15000 },
    { id: 'S04', name: '人民广场·站台灯箱', station: '人民广场', routeId: 'L12', type: '站台灯箱', price: 260, size: '3.0m × 1.5m', daily: 12600 },
    { id: 'S05', name: '人民广场·电子屏', station: '人民广场', routeId: 'L12', type: '电子屏', price: 400, size: '1920×1080', daily: 21000 },
    { id: 'S06', name: '湖州学院·候车亭', station: '湖州学院', routeId: 'L12', type: '候车亭', price: 150, size: '2.4m × 1.8m', daily: 9000 },
    { id: 'S07', name: '万达广场·车身广告', station: '东部新城万达', routeId: 'L12', type: '车身广告', price: 300, size: '整车包覆', daily: 16800 },
    { id: 'S08', name: '汽车总站·灯箱', station: '汽车总站', routeId: 'L3', type: '站台灯箱', price: 200, size: '3.0m × 1.5m', daily: 8600 },
    { id: 'S09', name: '市图书馆·候车亭', station: '市图书馆', routeId: 'L3', type: '候车亭', price: 160, size: '2.4m × 1.8m', daily: 5400 },
    { id: 'S10', name: '湖州学院·站台灯箱', station: '湖州学院', routeId: 'L3', type: '站台灯箱', price: 170, size: '3.0m × 1.5m', daily: 7700 },
    { id: 'S11', name: '太湖路·车身广告', station: '太湖路', routeId: 'L29', type: '车身广告', price: 280, size: '整车包覆', daily: 10200 },
    { id: 'S12', name: '奥体中心·电子屏', station: '奥体中心', routeId: 'M1', type: '电子屏', price: 450, size: '2560×1440', daily: 24000 }
  ];

  /* ---------- 初始投放单（相对今天生成，任何时候打开都有"正在占用"的效果） ---------- */
  function seedOrders() {
    var t = U.today();
    return [
      { id: 'O1001', slotId: 'S01', adTitle: '双十一家电狂欢节', client: '苏宁易购', start: U.addDays(t, -14), end: U.addDays(t, 11), budget: 12000, status: 'active', createdAt: U.addDays(t, -20) },
      { id: 'O1002', slotId: 'S03', adTitle: '新能源汽车试驾季', client: '比亚迪湖州店', start: U.addDays(t, -9), end: U.addDays(t, 6), budget: 18000, status: 'active', createdAt: U.addDays(t, -15) },
      { id: 'O1003', slotId: 'S04', adTitle: '秋冬新品奶茶', client: '茶百道', start: U.addDays(t, -25), end: U.addDays(t, 1), budget: 8600, status: 'active', createdAt: U.addDays(t, -28) },
      { id: 'O1004', slotId: 'S05', adTitle: '湖州马拉松报名', client: '市体育局', start: U.addDays(t, -6), end: U.addDays(t, 30), budget: 26000, status: 'active', createdAt: U.addDays(t, -10) },
      { id: 'O1005', slotId: 'S07', adTitle: '跨年购房节', client: '湖州新城地产', start: U.addDays(t, 5), end: U.addDays(t, 35), budget: 32000, status: 'pending', createdAt: U.addDays(t, -3) },
      { id: 'O1006', slotId: 'S09', adTitle: '开学季图书满减', client: '新华书店', start: U.addDays(t, -30), end: U.addDays(t, -2), budget: 5200, status: 'active', createdAt: U.addDays(t, -35) },
      { id: 'O1007', slotId: 'S11', adTitle: '太湖湾温泉度假', client: '太湖湾度假区', start: U.addDays(t, -12), end: U.addDays(t, 45), budget: 28000, status: 'active', createdAt: U.addDays(t, -16) },
      { id: 'O1008', slotId: 'S12', adTitle: '湖州车展', client: '湖州国际会展', start: U.addDays(t, 8), end: U.addDays(t, 22), budget: 21000, status: 'pending', createdAt: U.addDays(t, -1) },
      { id: 'O1009', slotId: 'S02', adTitle: '中秋月饼礼盒', client: '五芳斋', start: U.addDays(t, -60), end: U.addDays(t, -30), budget: 4800, status: 'ended', createdAt: U.addDays(t, -65) },
      { id: 'O1010', slotId: 'S01', adTitle: '国庆黄金周旅游', client: '中青旅', start: U.addDays(t, -70), end: U.addDays(t, -40), budget: 9800, status: 'ended', createdAt: U.addDays(t, -75) },
      { id: 'O1011', slotId: 'S08', adTitle: '医保政策宣传', client: '市医保局', start: U.addDays(t, -5), end: U.addDays(t, 25), budget: 15000, status: 'active', createdAt: U.addDays(t, -8) },
      { id: 'O1012', slotId: 'S06', adTitle: '校园音乐节', client: '湖州学院学生会', start: U.addDays(t, 3), end: U.addDays(t, 12), budget: 3600, status: 'pending', createdAt: U.addDays(t, -2) }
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