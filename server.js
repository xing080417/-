/* ============================================================
 *  server.js —— 极简后端（Node.js 内置模块，零依赖）
 *
 *  启动：node server.js        （或双击 start.bat）
 *  访问：http://localhost:8000
 *
 *  它做两件事：
 *   1. 把当前目录当静态网站发出去（index.html / assets / 截图 …）
 *   2. 提供 4 个接口，把整份数据存成 data/db.json
 *
 *      GET  /api/ping    健康检查
 *      GET  /api/state   读取全部数据
 *      PUT  /api/state   保存全部数据
 *      POST /api/reset   删除数据文件
 *
 *  数据是一条整体的 JSON（线路 + 广告位 + 投放单 + 日志），
 *  演示项目够用了；真要用数据库，把 readDb/writeDb 换成 SQL 即可。
 * ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT) || 8000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
};

/* ---------------- 数据读写 ---------------- */
function readDb() {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function writeDb(obj) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');   // 先写临时文件再改名，避免写一半断电
  fs.renameSync(tmp, DB_FILE);
}

function deleteDb() {
  try { fs.unlinkSync(DB_FILE); } catch (e) { /* 不存在就算了 */ }
}

/* ---------------- 工具 ---------------- */
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function lanAddress() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

/* ---------------- 静态文件 ---------------- */
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';

  const filePath = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));

  /* 防目录穿越 */
  if (!filePath.startsWith(ROOT)) return json(res, 403, { ok: false, error: 'forbidden' });

  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>404</h1><p>找不到：' + rel + '</p><p><a href="/">回首页</a></p>');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=600'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

/* ---------------- 服务器 ---------------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const p = url.pathname;

  /* ---- 接口 ---- */
  if (p.startsWith('/api/')) {
    try {
      if (p === '/api/ping' && req.method === 'GET') {
        return json(res, 200, { ok: true, mode: 'server', node: process.version, time: new Date().toISOString() });
      }

      if (p === '/api/state' && req.method === 'GET') {
        const db = readDb();
        return json(res, 200, db || { empty: true });
      }

      if (p === '/api/state' && (req.method === 'PUT' || req.method === 'POST')) {
        const raw = await readBody(req);
        let obj;
        try { obj = JSON.parse(raw); } catch (e) { return json(res, 400, { ok: false, error: '不是合法的 JSON' }); }
        if (!obj || !obj.slots || !obj.orders) return json(res, 400, { ok: false, error: '缺少 slots / orders' });
        writeDb(obj);
        return json(res, 200, { ok: true, savedAt: new Date().toISOString(), orders: obj.orders.length });
      }

      if (p === '/api/reset' && req.method === 'POST') {
        deleteDb();
        return json(res, 200, { ok: true, reset: true });
      }

      return json(res, 404, { ok: false, error: '没有这个接口：' + p });
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  }

  /* ---- 静态资源 ---- */
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { ok: false, error: 'method not allowed' });
  serveStatic(req, res, p);
});

server.listen(PORT, () => {
  const lan = lanAddress();
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║   广告投放管理系统 · 后端已启动              ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
  console.log('   本机访问：  http://localhost:' + PORT);
  console.log('   同一 WiFi： http://' + lan + ':' + PORT + '   （手机/同学可以直接打开）');
  console.log('   数据文件：  ' + DB_FILE);
  console.log('');
  console.log('   停止服务：  Ctrl + C');
  console.log('');
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error('端口 ' + PORT + ' 已被占用，换一个端口再试：  set PORT=8001 && node server.js');
  } else {
    console.error('启动失败：', e.message);
  }
  process.exit(1);
});