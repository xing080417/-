/* ============================================================
 *  plan.js —— 智能投放方案（输入主题 / 预算 / 日期 → 自动出组合）
 *
 *  与 schedule.js 的分工：
 *    schedule.js 回答"这个广告位这段时间能不能投"（单点位决策）
 *    plan.js     回答"这些钱、这段时间，该投哪些点位、各投几天"（组合决策）
 *
 *  算法三段式：
 *    1) 候选生成：逐个广告位用 SCH.evaluate 检查档期，被占用就顺延到释放日
 *    2) 打分排序：曝光效率（曝光/元）+ 行业与主题匹配加权 + 点位类型加权
 *    3) 预算分配：每个点位先给 3 天保底，再把剩余预算按"分高者优先"逐天加满
 * ============================================================ */
window.PLAN = (function () {
  'use strict';

  /* ---------- 行业知识库：决定"主题"往哪儿加权 ---------- */
  var INDUSTRY = {
    '教育培训': { boost: 0.20, label: '学生 / 家长',
      words: ['学生', '学校', '大学', '学院', '培训', '招生', '考试', '课程', '留学', '考研', '开学'],
      stations: ['交通大学', '五角场'], routes: ['M10', 'M1'] },
    '餐饮美食': { boost: 0.18, label: '商圈客流',
      words: ['奶茶', '咖啡', '火锅', '餐饮', '美食', '烘焙', '小吃', '外卖', '新店', '开业'],
      stations: ['人民广场', '南京东路', '新天地', '徐家汇'], routes: ['M1', 'M2'] },
    '汽车出行': { boost: 0.18, label: '购车人群',
      words: ['汽车', '试驾', '4S', '新能源', '电动', '车展', '出行'],
      stations: ['上海火车站', '虹桥火车站'], routes: ['M1', 'M2'] },
    '数码家电': { boost: 0.15, label: '家庭采购',
      words: ['家电', '数码', '手机', '电脑', '空调', '冰箱', '电器', '双十一'],
      stations: ['人民广场', '徐家汇', '南京东路'], routes: ['M1', 'M2'] },
    '房产家居': { boost: 0.15, label: '改善型家庭',
      words: ['楼盘', '房产', '住宅', '家居', '装修', '建材', '购房'],
      stations: ['陆家嘴', '世纪大道', '嘉定新城'], routes: ['M2', 'M11'] },
    '文旅酒店': { boost: 0.20, label: '游客 / 家庭',
      words: ['旅游', '景区', '酒店', '度假', '乐园', '亲子', '迪士尼', '外滩'],
      stations: ['迪士尼', '豫园', '陆家嘴'], routes: ['M11', 'M10'] },
    '医疗健康': { boost: 0.15, label: '社区居民',
      words: ['医院', '体检', '口腔', '药店', '健康', '医保', '诊所', '养老'],
      stations: ['陕西南路', '上海南站', '静安寺'], routes: ['M1', 'M2'] },
    '本地生活': { boost: 0.12, label: '周边家庭',
      words: ['超市', '商场', '促销', '团购', '洗衣', '维修', '便民'],
      stations: ['人民广场', '五角场', '新天地'], routes: ['M1', 'M10'] }
  };

  var STRATEGIES = {
    balanced: { label: '均衡推荐', desc: '按「曝光效率」排序，兼顾覆盖广度' },
    max: { label: '曝光最大', desc: '优先高曝光点位，适合打品牌声量' },
    save: { label: '省钱优先', desc: '优先单价低的点位，把预算摊薄到更长周期' }
  };

  var line = 'all';          // 线路筛选
  var form = null;           // 表单状态
  var last = null;           // 上一次计算结果

  function defaults() {
    return {
      theme: '复旦大学 2027 年招生宣传',
      industry: '教育培训',
      budget: 50000,
      start: U.addDays(U.today(), 3),
      days: 14,
      strategy: 'balanced',
      line: 'all'
    };
  }

  /* ============================================================
   *  1. 候选生成
   * ============================================================ */
  function candidates(f) {
    var start = f.start;
    var end = U.addDays(start, f.days - 1);
    var rows = [];

    DB.slots.forEach(function (s) {
      var r = DB.route(s.routeId);
      if (!r) return;
      if (f.line === 'bus' && r.type !== 'bus') return;
      if (f.line === 'metro' && r.type !== 'metro') return;

      var ev = SCH.evaluate(s.id, start, end);
      if (!ev.ok) return;

      /* 档期被占用 → 顺延到释放日；等太久的直接淘汰 */
      var realStart = start, wait = 0, shift = '';
      if (ev.status !== 'free') {
        if (!ev.earliest) return;            // 一年内排不下
        realStart = ev.earliest.start;
        wait = ev.earliest.waitDays;
        if (wait > 45) return;               // 要等一个半月以上的，不推荐
        var occ = ev.conflicts.length ? ev.conflicts[ev.conflicts.length - 1] : null;
        shift = ev.status === 'busy'
          ? '原档期已满，顺延 ' + wait + ' 天'
          : '部分冲突，顺延 ' + wait + ' 天';
        if (occ) shift += '（占用至 ' + occ.order.end + '）';
      }

      /* 主题 + 行业加权 */
      var ind = INDUSTRY[f.industry] || {};
      var boost = 0, reasons = [];
      if ((ind.stations || []).indexOf(s.station) >= 0) {
        boost += ind.boost || 0.15;
        reasons.push('「' + s.station + '」正是该行业的主力场景');
      }
      if ((ind.routes || []).indexOf(s.routeId) >= 0) {
        boost += 0.05;
        reasons.push(r.name + ' 客群与行业重合');
      }
      (ind.words || []).forEach(function (w) {
        if (f.theme && f.theme.indexOf(w) >= 0) boost += 0.02;
      });

      var typeReason = s.type === '电子屏' ? '动态屏，可播视频素材'
        : s.type === '包柱' ? '360° 环绕，站厅视觉中心'
        : s.type === '通道贴' ? '通道必经，触达率高'
        : s.type === '车厢看板' ? '车厢密闭空间，停留时间长'
        : s.type === '站厅灯箱' ? '停留时间长，曝光充分'
        : '近距离触达，性价比高';
      reasons.push(typeReason);

      var efficiency = s.daily / s.price;                 // 每天每元买到的曝光
      rows.push({
        slot: s, route: r, ev: ev,
        wait: wait, shift: shift,
        start: realStart,
        days: f.days,
        exposure: s.daily * f.days,
        cost: s.price * f.days,
        eff: efficiency,
        score: efficiency * (1 + Math.min(boost, 0.40)),
        boost: Math.min(boost, 0.40),
        reasons: reasons.slice(0, 2)
      });
    });

    return rows;
  }

  /* ============================================================
   *  2. 排序 + 选择（保证站点不重复、线路不过度集中）
   * ============================================================ */
  function shortlist(f, rows) {
    var sorted = rows.slice();
    if (f.strategy === 'max') {
      sorted.sort(function (a, b) { return b.exposure - a.exposure; });
    } else if (f.strategy === 'save') {
      sorted.sort(function (a, b) {
        return (a.slot.price - b.slot.price) || (b.eff - a.eff);
      });
    } else {
      sorted.sort(function (a, b) { return b.score - a.score; });
    }

    var chosen = [], usedStation = {}, usedRoute = {}, MAX = 8;

    sorted.forEach(function (r) {
      if (chosen.length >= MAX) return;
      if (f.strategy === 'save' && r.slot.price > f.budget / 6) return;
      if (usedStation[r.slot.station]) return;              // 同一站点只保留一个
      var rc = usedRoute[r.slot.routeId] || 0;
      if (rc >= 2) return;                                 // 每条线路最多 2 个
      chosen.push(r);
      usedStation[r.slot.station] = 1;
      usedRoute[r.slot.routeId] = rc + 1;
    });

    return chosen;
  }

  /* ============================================================
   *  3. 预算分配：先保底 3 天，再按分数逐天加满
   * ============================================================ */
  function allocate(f, chosen) {
    var MIN_DAYS = 3;

    /* 先看保底天数是否付得起，付不起就按价格从低到高裁掉 */
    var affordable = [], left = f.budget;
    chosen.slice().sort(function (a, b) { return a.slot.price - b.slot.price; })
      .forEach(function (c) {
        if (c.slot.price * MIN_DAYS <= left) {
          affordable.push(c);
          left -= c.slot.price * MIN_DAYS;
        }
      });

    if (!affordable.length) {
      var cheapest = chosen.slice().sort(function (a, b) { return a.slot.price - b.slot.price; })[0];
      return { overBudget: true, cheapest: cheapest, items: [], remaining: f.budget };
    }

    /* 恢复成原来的排序（分数从高到低），保证展示顺序好看 */
    affordable.sort(function (a, b) { return chosen.indexOf(a) - chosen.indexOf(b); });

    affordable.forEach(function (c) { c.days = MIN_DAYS; });
    var spent = affordable.reduce(function (a, c) { return a + c.slot.price * MIN_DAYS; }, 0);
    var remaining = f.budget - spent;

    /* 逐天加：每次给"分数最高且还加得起"的点位 +1 天 */
    var guard = 0;
    while (guard++ < 400) {
      var best = null;
      affordable.forEach(function (c) {
        if (c.days >= f.days) return;
        if (c.slot.price > remaining) return;
        if (!best || c.score > best.score) best = c;
      });
      if (!best) break;
      best.days += 1;
      remaining -= best.slot.price;
    }

    var items = affordable.map(function (c) {
      return {
        slot: c.slot, route: c.route, wait: c.wait, shift: c.shift,
        start: c.start,
        end: U.addDays(c.start, c.days - 1),
        days: c.days,
        cost: c.slot.price * c.days,
        exposure: c.slot.daily * c.days,
        score: c.score, reasons: c.reasons, boost: c.boost,
        eff: c.eff
      };
    });

    return { overBudget: false, items: items, remaining: remaining };
  }

  /* ============================================================
   *  4. 主流程
   * ============================================================ */
  function build(f) {
    var rows = candidates(f);
    if (!rows.length) {
      return { ok: false, reason: '没有符合条件的广告位，换个线路或放宽档期试试', form: f };
    }
    var chosen = shortlist(f, rows);
    var alloc = allocate(f, chosen);

    if (alloc.overBudget) {
      return {
        ok: false, form: f, overBudget: true,
        cheapest: alloc.cheapest,
        reason: '预算不足以覆盖最小档期（3 天）。' +
          (alloc.cheapest ? '最低的单点位「' + alloc.cheapest.slot.name + '」需 ¥' +
            (alloc.cheapest.slot.price * 3) + ' 才能投 3 天。' : '')
      };
    }

    var items = alloc.items;
    var cost = items.reduce(function (a, x) { return a + x.cost; }, 0);
    var exposure = items.reduce(function (a, x) { return a + x.exposure; }, 0);
    var routes = [], stations = 0, shifted = 0, maxWait = 0;
    items.forEach(function (x) {
      if (routes.indexOf(x.slot.routeId) < 0) routes.push(x.slot.routeId);
      stations += 1;
      if (x.wait > 0) { shifted += 1; maxWait = Math.max(maxWait, x.wait); }
    });

    var notes = [], risks = [];

    notes.push('按「' + STRATEGIES[f.strategy].label + '」策略排序：' + STRATEGIES[f.strategy].desc + '。');
    notes.push('从 ' + rows.length + ' 个可投点位中筛出 ' + items.length +
      ' 个，覆盖 ' + routes.length + ' 条线路 / ' + stations + ' 个站点，站点互不重复。');
    notes.push('预算 ' + U.money(f.budget) + '，本方案预计花费 ' + U.money(cost) +
      '（' + U.pct(cost, f.budget) + '%），剩余 ' + U.money(alloc.remaining) + '。');

    var ind = INDUSTRY[f.industry];
    if (ind) {
      notes.push('行业「' + f.industry + '」匹配人群：' + ind.label +
        '，点位优先落在 ' + ind.stations.slice(0, 2).join(' / ') + ' 一带。');
    }
    if (shifted) {
      notes.push(shifted + ' 个点位的原档期已被占用，已自动顺延到释放日，最长等待 ' + maxWait + ' 天。');
      risks.push('warn:顺延提示|有 ' + shifted + ' 个点位未能按原计划起始日期上线，如需准时上线请改用「排期」页查看替代点位。');
    }
    if (alloc.remaining > f.budget * 0.3 && items.length < 8) {
      risks.push('info:预算还有余量|剩余 ' + U.money(alloc.remaining) +
        '，可再追加 1 个点位或把现有档期延长，以获得更多曝光。');
    }
    if (routes.length < 2) {
      risks.push('warn:覆盖单一|当前方案集中在 1 条线路，建议补充其他线路以扩大覆盖人群。');
    }
    var dayRange = items.map(function (x) { return x.days; });
    var minD = Math.min.apply(null, dayRange), maxD = Math.max.apply(null, dayRange);
    if (minD !== maxD) {
      notes.push('各点位投放天数为 ' + minD + '~' + maxD + ' 天（在预算内按曝光效率动态分配）。');
    }

    return {
      ok: true, form: f, items: items, notes: notes, risks: risks,
      cost: cost, exposure: exposure, remaining: alloc.remaining,
      routes: routes.length, stations: stations,
      cpm: exposure ? cost / exposure * 1000 : 0,
      usage: U.pct(cost, f.budget),
      candidates: rows.length,
      themeMatched: items.filter(function (x) { return x.boost > 0.05; }).length
    };
  }

  /* ============================================================
   *  渲染
   * ============================================================ */
  function formHTML(f) {
    var opt = function (v, label, cur) {
      return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + label + '</option>';
    };
    return '' +
      '<div class="card"><div class="card-hd"><h3>投放需求</h3>' +
      '<span class="hint">改任意一项即时重算</span></div><div class="card-bd">' +
      '<div class="field"><label>投放主题 / 品牌</label>' +
      '<input id="pl-theme" type="text" value="' + U.esc(f.theme) + '" placeholder="例：复旦大学 2027 年招生宣传">' +
      '</div>' +
      '<div class="chips" style="margin:8px 0 14px">' +
      '<span class="chip" data-ex="复旦大学 2027 年招生宣传|教育培训">招生季</span>' +
      '<span class="chip" data-ex="茶百道新华路新店开业|餐饮美食">奶茶新店</span>' +
      '<span class="chip" data-ex="迪士尼冬季亲子游|文旅酒店">亲子乐园</span>' +
      '</div>' +
      '<div class="row2">' +
      '<div class="field"><label>行业品类</label><select id="pl-industry">' +
      Object.keys(INDUSTRY).map(function (k) { return opt(k, k, f.industry); }).join('') +
      '</select></div>' +
      '<div class="field"><label>投放策略</label><select id="pl-strategy">' +
      Object.keys(STRATEGIES).map(function (k) { return opt(k, STRATEGIES[k].label, f.strategy); }).join('') +
      '</select></div>' +
      '</div>' +
      '<div class="row2" style="margin-top:12px">' +
      '<div class="field"><label>总预算（元）</label>' +
      '<input id="pl-budget" type="number" min="300" step="500" value="' + f.budget + '"></div>' +
      '<div class="field"><label>投放天数</label>' +
      '<input id="pl-days" type="number" min="3" max="60" step="1" value="' + f.days + '"></div>' +
      '</div>' +
      '<div class="row2" style="margin-top:12px">' +
      '<div class="field"><label>开始日期</label>' +
      '<input id="pl-start" type="date" value="' + f.start + '"></div>' +
      '<div class="field"><label>线路范围</label><select id="pl-line">' +
      opt('all', '全部线路', f.line) + opt('bus', '只看公交', f.line) + opt('metro', '只看地铁', f.line) +
      '</select></div>' +
      '</div>' +
      '<div style="margin-top:16px;display:flex;gap:8px">' +
      '<button class="btn primary" id="pl-run" style="flex:1">生成投放方案</button>' +
      '<button class="btn" id="pl-reset">恢复示例</button>' +
      '</div>' +
      '<div class="hint" style="margin-top:10px;font-size:11.5px;color:var(--muted)">' +
      '方案会自动检查每个点位的占用情况：已被占用的会顺延到释放日，等待超过 45 天的不推荐。</div>' +
      '</div></div>';
  }

  function kpi(title, value, unit, sub, ico, color) {
    return '<div class="card kpi"><div class="k-top"><span class="k-ico" style="background:' +
      color + '1a;color:' + color + '">' + ico + '</span>' + title + '</div>' +
      '<div class="k-val">' + value + (unit ? '<small>' + unit + '</small>' : '') + '</div>' +
      '<div class="k-sub">' + sub + '</div></div>';
  }

  function resultHTML(res) {
    if (!res) return '<div class="card"><div class="card-bd"><div class="empty">' +
      '<span class="big">◈</span>填写左侧需求，点「生成投放方案」</div></div></div>';

    if (!res.ok) {
      var msg = res.reason;
      var extra = res.cheapest
        ? '<div style="margin-top:8px">建议：把预算提高到 ' + U.money(res.cheapest.slot.price * 3) +
          ' 以上，或把投放天数降到 3 天。</div>'
        : '';
      return '<div class="card"><div class="card-bd"><div class="note danger">' +
        '<span class="ico">!</span><div>' + U.esc(msg) + extra + '</div></div></div></div>';
    }

    var h = [];
    h.push('<div class="grid g4" style="margin-bottom:14px">' +
      kpi('预计花费', U.money(res.cost), '', '预算使用率 ' + res.usage + '%', '¥', '#2563eb') +
      kpi('预计总曝光', (res.exposure / 10000).toFixed(1) + ' 万', '人次', '千次曝光成本 ¥' + res.cpm.toFixed(1), '◉', '#0d9488') +
      kpi('覆盖线路', res.routes + ' 条', '', res.stations + ' 个站点组合', '⌘', '#d97706') +
      kpi('预算结余', U.money(res.remaining), '', res.remaining > 0 ? '可用于追加或延期' : '已用满', '◷', '#7c3aed') +
      '</div>');

    /* 组合明细 */
    h.push('<div class="card" style="margin-bottom:14px"><div class="card-hd">' +
      '<h3>推荐组合</h3><div class="sp"><span class="badge primary">' + STRATEGIES[res.form.strategy].label +
      '</span><span class="badge gray">' + res.items.length + ' 个点位</span></div></div>' +
      '<div class="card-bd tight"><div class="tbl-wrap"><table class="tbl"><thead><tr>' +
      '<th>广告位</th><th>线路 · 站点</th><th>建议档期</th><th class="num">天数</th>' +
      '<th class="num">单价</th><th class="num">小计</th><th class="num">预计曝光</th><th>推荐理由</th><th></th>' +
      '</tr></thead><tbody>');

    res.items.forEach(function (x, i) {
      h.push('<tr>' +
        '<td><b>' + U.esc(x.slot.name) + '</b><div class="sub">' + U.esc(x.slot.type) + ' · ' + U.esc(x.slot.size) + '</div></td>' +
        '<td>' + U.esc(x.route.name) + '<div class="sub">' + U.esc(x.slot.station) + '</div></td>' +
        '<td>' + x.start + ' ~ ' + x.end +
        (x.wait > 0 ? '<div class="sub" style="color:var(--warn)">顺延 ' + x.wait + ' 天</div>' : '') + '</td>' +
        '<td class="num">' + x.days + '</td>' +
        '<td class="num">' + U.money(x.slot.price) + '</td>' +
        '<td class="num"><b>' + U.money(x.cost) + '</b></td>' +
        '<td class="num">' + (x.exposure / 10000).toFixed(1) + ' 万</td>' +
        '<td style="max-width:220px"><span class="sub" style="color:#475569">' + U.esc(x.reasons[0] || '') + '</span>' +
        (x.boost > 0.05 ? ' <span class="badge ok" style="transform:scale(.9)">主题匹配</span>' : '') + '</td>' +
        '<td><button class="btn sm" data-go="#/schedule?slot=' + x.slot.id + '&days=' + x.days + '">看档期</button></td>' +
        '</tr>');
    });

    h.push('</tbody></table></div></div></div>');

    /* 决策说明 + 风险 */
    h.push('<div class="grid g2" style="margin-bottom:14px">');
    h.push('<div class="card"><div class="card-hd"><h3>决策依据</h3><span class="hint">算法怎么算出这份方案</span></div><div class="card-bd">');
    res.notes.forEach(function (n, i) {
      h.push('<div class="li-row"><div><div class="d" style="font-size:12px;line-height:1.7">' +
        (i + 1) + '. ' + U.esc(n) + '</div></div></div>');
    });
    h.push('</div></div>');

    h.push('<div class="card"><div class="card-hd"><h3>风险与建议</h3></div><div class="card-bd">');
    if (!res.risks.length) {
      h.push('<div class="note ok"><span class="ico">✓</span><div>档期、预算、覆盖范围均正常，可直接生成投放单。</div></div>');
    } else {
      res.risks.forEach(function (r) {
        var parts = r.split('|');
        var kind = parts[0].split(':')[0];
        var title = parts[0].split(':')[1];
        h.push('<div class="note ' + (kind === 'warn' ? 'warn' : 'info') + '" style="margin-bottom:8px">' +
          '<span class="ico">' + (kind === 'warn' ? '!' : 'i') + '</span><div><b>' + U.esc(title) + '</b><br>' +
          U.esc(parts[1] || '') + '</div></div>');
      });
    }
    h.push('</div></div></div>');

    /* 操作 */
    h.push('<div class="card"><div class="card-bd" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn primary" data-act="apply-plan">一键生成 ' + res.items.length + ' 条投放单</button>' +
      '<button class="btn" data-act="copy-plan">复制方案文本</button>' +
      '<button class="btn" data-act="goto-orders">去投放单管理</button>' +
      '<span class="hint" style="margin-left:auto">生成后可在「投放单」里继续改期 / 续投 / 下架</span>' +
      '</div></div>');

    return h.join('');
  }

  function view() {
    if (!form) form = defaults();
    if (!last) last = build(form);

    return '<div class="page-hd"><h2>智能投放方案</h2>' +
      '<p>输入主题、预算、日期，系统自动排出点位组合、天数与花费</p>' +
      '<div class="sp"><button class="btn sm" data-go="#/schedule">手动排期</button>' +
      '<button class="btn sm primary" data-go="#/map">看资源分布</button></div></div>' +
      '<div class="grid g-1-2">' +
      '<div id="pl-form">' + formHTML(form) + '</div>' +
      '<div id="pl-result">' + resultHTML(last) + '</div>' +
      '</div>';
  }

  /* ============================================================
   *  事件
   * ============================================================ */
  function syncForm() {
    var f = form;
    f.theme = document.getElementById('pl-theme').value;
    f.industry = document.getElementById('pl-industry').value;
    f.strategy = document.getElementById('pl-strategy').value;
    f.budget = Math.max(300, Number(document.getElementById('pl-budget').value) || 300);
    f.days = Math.min(60, Math.max(3, Number(document.getElementById('pl-days').value) || 14));
    f.start = document.getElementById('pl-start').value || U.addDays(U.today(), 3);
    f.line = document.getElementById('pl-line').value;
  }

  function recompute() {
    var box = document.getElementById('pl-result');
    if (!box) return;
    last = build(form);
    box.innerHTML = resultHTML(last);
  }

  function planText() {
    var r = last;
    if (!r || !r.ok) return '';
    var L = [];
    L.push('【广告投放方案】' + (r.form.theme || '未命名'));
    L.push('行业：' + r.form.industry + '　策略：' + STRATEGIES[r.form.strategy].label);
    L.push('周期：' + r.form.start + ' 起 ' + r.form.days + ' 天　预算：' + U.money(r.form.budget));
    L.push('');
    L.push('点位组合：');
    r.items.forEach(function (x, i) {
      L.push('  ' + (i + 1) + '. ' + x.slot.name + '（' + x.route.name + ' · ' + x.slot.station + '）');
      L.push('     ' + x.start + ' ~ ' + x.end + '　' + x.days + ' 天　' + U.money(x.cost) +
        '　预计曝光 ' + (x.exposure / 10000).toFixed(1) + ' 万');
    });
    L.push('');
    L.push('合计：' + U.money(r.cost) + '（预算使用率 ' + r.usage + '%），预计总曝光 ' +
      (r.exposure / 10000).toFixed(1) + ' 万人次，千次曝光成本 ¥' + r.cpm.toFixed(1));
    return L.join('\n');
  }

  function copyText(text) {
    var done = function () { APP.toast('方案文本已复制，可直接粘贴到文档里', 'ok'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else { fallback(); }
    } catch (e) { fallback(); }

    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch (e2) {
        APP.toast('复制失败，请手动选择文本', 'err');
      }
      document.body.removeChild(ta);
    }
  }

  function apply() {
    var r = last;
    if (!r || !r.ok) { APP.toast('请先生成方案', 'err'); return; }
    var t = U.today();
    var ids = [];
    r.items.forEach(function (x) {
      var id = U.uid('O');
      DB.addOrder({
        id: id,
        slotId: x.slot.id,
        adTitle: r.form.theme || '智能方案投放',
        client: r.form.industry + '客户',
        start: x.start,
        end: x.end,
        budget: x.cost,
        status: x.start <= t ? 'active' : 'pending',
        createdAt: t,
        source: 'plan'
      });
      ids.push(id);
    });
    DB.log('info', '智能方案生成 ' + ids.length + ' 条投放单：' + (r.form.theme || '未命名') +
      '（' + U.money(r.cost) + '）');
    APP.toast('已生成 ' + ids.length + ' 条投放单', 'ok');
    APP.go('#/orders');
  }

  function mount() {
    if (!form) form = defaults();

    var run = document.getElementById('pl-run');
    var reset = document.getElementById('pl-reset');

    if (run) run.addEventListener('click', function () { syncForm(); recompute(); });

    if (reset) reset.addEventListener('click', function () {
      form = defaults();
      last = null;
      APP.render();
      APP.toast('已恢复示例参数', 'ok');
    });

    /* 输入即算：只重绘右侧结果，表单本身不动，输入框不会失焦 */
    ['pl-theme', 'pl-industry', 'pl-strategy', 'pl-budget', 'pl-days', 'pl-start', 'pl-line']
      .forEach(function (id) {
        var el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('change', function () { syncForm(); recompute(); });
        if (el.tagName === 'INPUT' && el.type !== 'date') {
          el.addEventListener('input', function () { syncForm(); recompute(); });
        }
      });

    /* 示例主题 */
    Array.prototype.forEach.call(document.querySelectorAll('[data-ex]'), function (chip) {
      chip.addEventListener('click', function () {
        var parts = chip.getAttribute('data-ex').split('|');
        form.theme = parts[0];
        form.industry = parts[1];
        var ti = document.getElementById('pl-theme');
        var si = document.getElementById('pl-industry');
        if (ti) ti.value = parts[0];
        if (si) si.value = parts[1];
        recompute();
      });
    });

    /* 结果区按钮 */
    var box = document.getElementById('pl-result');
    if (box) {
      box.addEventListener('click', function (e) {
        var go2 = e.target.closest('[data-go]');
        if (go2) { APP.go(go2.getAttribute('data-go')); return; }

        var ap = e.target.closest('[data-act="apply-plan"]');
        if (ap) { apply(); return; }

        var cp = e.target.closest('[data-act="copy-plan"]');
        if (cp) { copyText(planText()); return; }

        var go3 = e.target.closest('[data-act="goto-orders"]');
        if (go3) { APP.go('#/orders'); return; }
      });
    }
  }

  return { view: view, mount: mount, build: build, get state() { return { form: form, last: last }; } };
})();