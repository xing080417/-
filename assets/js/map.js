/* ============================================================
 *  map.js —— 广告位地图（SVG 自绘，不依赖任何外部瓦片）
 *  设计说明：站点经纬度投影到 1000×640 画布，点击站点查看该站
 *  全部广告位的占用状态、释放日期与等待天数，并可直接跳转排期。
 * ============================================================ */
window.MAPV = (function () {
  var st = { line: 'all', status: 'all', station: null };

  function slotColor(sum) {
    if (sum.state === 'busy') return '#ef4444';
    if (sum.state === 'reserved') return '#f59e0b';
    return '#10b981';
  }

  function stationInfo(name) {
    var slots = DB.slots.filter(function (s) { return s.station === name; });
    var busy = 0, free = 0;
    slots.forEach(function (s) {
      var sum = SCH.slotSummary(s.id);
      if (sum.state === 'busy' || sum.state === 'reserved') busy++; else free++;
    });
    return { slots: slots, busy: busy, free: free };
  }

  function visible(routeId, info) {
    if (st.line !== 'all' && routeId !== st.line) return false;
    if (st.status === 'free' && info.busy > 0) return false;
    if (st.status === 'busy' && info.free > 0) return false;
    return true;
  }

  function svgMarkup(compact) {
    var out = [];
    out.push('<svg class="map-svg" viewBox="0 0 1000 640" preserveAspectRatio="xMidYMid meet" role="img" aria-label="线路与广告位分布图">');
    out.push('<defs>');
    out.push('<pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">' +
      '<path d="M 50 0 L 0 0 0 50" fill="none" stroke="#e8eefb" stroke-width="1"/></pattern>');
    out.push('<linearGradient id="water" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#dbeafe"/><stop offset="1" stop-color="#eff6ff"/></linearGradient>');
    out.push('</defs>');
    out.push('<rect width="1000" height="640" fill="#fbfdff"/>');
    out.push('<rect width="1000" height="640" fill="url(#grid)"/>');
    /* 黄浦江示意水带（上海市域内南北向贯穿） */
    out.push('<path d="M 486 -30 C 520 110, 452 210, 492 320 C 528 420, 470 520, 512 690" fill="none" stroke="url(#water)" stroke-width="42" opacity=".5" stroke-linecap="round"/>');
    out.push('<text x="524" y="252" font-size="12" fill="#93b4d8" transform="rotate(74 524 252)">黄 浦 江</text>');

    DB.routes.forEach(function (r) {
      var pts = r.points;
      if (!pts || pts.length < 2) return;
      var dim = (st.line === 'all' || st.line === r.id) ? 1 : 0.16;

      var d = pts.map(function (p, i) {
        return (i === 0 ? 'M ' : 'L ') + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
      }).join(' ');

      out.push('<g opacity="' + dim + '">');
      /* 线路光晕 */
      out.push('<path d="' + d + '" fill="none" stroke="' + r.color + '" stroke-width="12" opacity=".14" stroke-linecap="round" stroke-linejoin="round"/>');
      out.push('<path d="' + d + '" fill="none" stroke="' + r.color + '" stroke-width="4" ' +
        (r.type === 'metro' ? 'stroke-dasharray="12 8" ' : '') + 'stroke-linecap="round" stroke-linejoin="round"/>');

      /* 站点与广告位 */
      pts.forEach(function (p) {
        var info2 = stationInfo(p.name);
        var color = info2.free > 0 && info2.busy === 0 ? '#10b981' : (info2.busy > 0 && info2.free === 0 ? '#ef4444' : '#f59e0b');
        var sel = st.station === p.name;
        var hideByStatus = (st.status === 'free' && info2.busy > 0) || (st.status === 'busy' && info2.free > 0);
        out.push('<g class="st-group" data-station="' + U.esc(p.name) + '" opacity="' + (hideByStatus ? 0.18 : 1) + '" style="cursor:pointer">');
        if (sel) out.push('<circle cx="' + p.x + '" cy="' + p.y + '" r="16" fill="none" stroke="' + r.color + '" stroke-width="2" opacity=".55"/>');
        out.push('<circle cx="' + p.x + '" cy="' + p.y + '" r="9" fill="#fff" stroke="' + r.color + '" stroke-width="3"/>');
        out.push('<circle cx="' + p.x + '" cy="' + p.y + '" r="3.6" fill="' + color + '"/>');
        /* 站名 */
        var anchor = p.x > 820 ? 'end' : (p.x < 180 ? 'start' : 'middle');
        var dy = p.y > 560 ? -16 : 24;
        out.push('<text x="' + p.x + '" y="' + (p.y + dy) + '" text-anchor="' + anchor + '" font-size="12" fill="#334155" font-weight="500">' + U.esc(p.name) + '</text>');
        /* 广告位数量角标 */
        if (info2.slots.length) {
          out.push('<g transform="translate(' + (p.x + 11) + ',' + (p.y - 11) + ')">');
          out.push('<circle r="7.5" fill="' + color + '"/>');
          out.push('<text x="0" y="3.4" text-anchor="middle" font-size="9" fill="#fff" font-weight="700">' + info2.slots.length + '</text>');
          out.push('</g>');
        }
        out.push('</g>');
      });

      /* 线路名标签 */
      var mid = pts[Math.floor(pts.length / 2)];
      out.push('<text x="' + (mid.x + 14) + '" y="' + (mid.y - 14) + '" font-size="11" fill="' + r.color + '" font-weight="600" opacity=".9">' + U.esc(r.name.replace('上海地铁 ', '').replace('（示意）', '')) + '</text>');
      out.push('</g>');
    });

    if (!compact) {
      out.push('<g opacity=".6"><text x="980" y="618" text-anchor="end" font-size="10.5" fill="#94a3b8">示意图 · 站点坐标采用上海市实际经纬度投影</text></g>');
    }
    out.push('</svg>');
    return out.join('');
  }

  function legend() {
    return '<div class="map-legend">' +
      '<div><i style="background:#10b981"></i>全部空闲</div>' +
      '<div><i style="background:#f59e0b"></i>部分占用</div>' +
      '<div><i style="background:#ef4444"></i>全部占用</div>' +
      '<div style="margin-top:3px;color:#94a3b8">圆点数字 = 该站广告位数</div>' +
      '</div>';
  }

  function panelHtml(name) {
    if (!name) {
      return '<div class="empty"><span class="big">◉</span>点击地图上的站点<br/>查看该站广告位占用与释放时间</div>';
    }
    var info = stationInfo(name);
    var routeNames = DB.routes.filter(function (r) {
      return r.stations.some(function (s) { return s.name === name; });
    }).map(function (r) { return r.name; }).join(' · ');

    var rows = info.slots.map(function (s) {
      var sum = SCH.slotSummary(s.id);
      var badge = sum.state === 'busy'
        ? '<span class="badge danger"><span class="dot"></span>占用至 ' + sum.until + '</span>'
        : sum.state === 'reserved'
          ? '<span class="badge warn"><span class="dot"></span>已预定 ' + sum.since + '</span>'
          : '<span class="badge ok"><span class="dot"></span>空闲</span>';
      var line2 = sum.state === 'free'
        ? (sum.nextBooked ? '下一笔预定：' + sum.nextBooked : '暂无预定，可随时投放')
        : '释放日 ' + sum.releaseDate + ' · 需等待 ' + sum.waitDays + ' 天';
      return '<div class="li-row">' +
        '<div><div class="t">' + U.esc(s.name) + '</div>' +
        '<div class="d">' + U.esc(s.type) + ' · ' + U.esc(s.size) + ' · ' + U.money(s.price) + '/天</div>' +
        '<div class="d">' + line2 + '</div></div>' +
        '<div class="right">' + badge + '<div style="margin-top:6px">' +
        '<button class="btn sm primary" data-act="map-plan" data-slot="' + s.id + '">去排期</button>' +
        '</div></div></div>';
    }).join('');

    return '<div class="card-hd"><h3>' + U.esc(name) + '</h3>' +
      '<span class="hint">' + U.esc(routeNames) + '</span></div>' +
      '<div class="card-bd tight">' + (rows || '<div class="empty">该站暂无广告位</div>') + '</div>';
  }

  function view() {
    var chips = '<div class="seg" id="map-line">' +
      '<button data-line="all" class="' + (st.line === 'all' ? 'on' : '') + '">全部线路</button>' +
      DB.routes.map(function (r) {
        return '<button data-line="' + r.id + '" class="' + (st.line === r.id ? 'on' : '') + '">' + U.esc(r.name.replace('（示意）', '')) + '</button>';
      }).join('') + '</div>';

    var stat = '<div class="seg" id="map-status">' +
      '<button data-status="all" class="' + (st.status === 'all' ? 'on' : '') + '">全部状态</button>' +
      '<button data-status="free" class="' + (st.status === 'free' ? 'on' : '') + '">仅看空闲</button>' +
      '<button data-status="busy" class="' + (st.status === 'busy' ? 'on' : '') + '">仅看占用</button>' +
      '</div>';

    return '<div class="page-hd"><h2>广告位地图</h2>' +
      '<p>点击站点查看占用情况、释放日期与等待天数，可直接进入排期</p>' +
      '<div class="sp">' + chips + stat + '</div></div>' +
      '<div class="grid g-2-1">' +
      '<div class="card"><div class="card-hd"><h3>线路与广告位分布</h3>' +
      '<span class="hint">绿色 = 有空位，橙色 = 部分占用，红色 = 全部占用</span></div>' +
      '<div class="card-bd"><div class="map-wrap">' + svgMarkup(false) + legend() + '</div></div></div>' +
      '<div class="card" id="map-panel">' + panelHtml(st.station) + '</div>' +
      '</div>';
  }

  function mount() {
    var root = document.getElementById('view');
    if (!root) return;

    root.querySelectorAll('#map-line button').forEach(function (b) {
      b.addEventListener('click', function () {
        st.line = b.getAttribute('data-line'); APP.render();
      });
    });
    root.querySelectorAll('#map-status button').forEach(function (b) {
      b.addEventListener('click', function () {
        st.status = b.getAttribute('data-status'); APP.render();
      });
    });
    root.querySelectorAll('[data-station]').forEach(function (g) {
      g.addEventListener('click', function () {
        var n = g.getAttribute('data-station');
        st.station = (st.station === n) ? null : n;
        APP.render();
        if (st.station) {
          /* 窄屏时详情面板在地图下方，自动滚过去，避免"点了没反应"的错觉 */
          setTimeout(function () {
            var p = document.getElementById('map-panel');
            if (!p) return;
            var r = p.getBoundingClientRect();
            if (r.top > window.innerHeight - 100 || r.bottom < 60) {
              p.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 40);
        }
      });
    });
    root.querySelectorAll('[data-act="map-plan"]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = b.getAttribute('data-slot');
        var s = DB.slot(id);
        APP.go('#/schedule?slot=' + id + '&start=' + U.today() + '&days=' + 15);
      });
    });
  }

  function embed() {
    return '<div class="map-wrap" style="cursor:pointer" data-act="go-map">' + svgMarkup(true) + legend() + '</div>';
  }

  return { view: view, mount: mount, embed: embed, panelHtml: panelHtml };
})();