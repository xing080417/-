/* ============================================================
 *  i18n.js —— 界面中英文对照表
 *
 *  做法很朴素：页面渲染完后，把文本节点里"整句等于左侧词条"的内容换成英文。
 *  这样不用改每一个模板，代价是：动态拼出来的句子（比如"还需 12 天"）不会被翻译。
 *
 *  想加词条：直接在 DICT 里加一行 '中文': 'English' 即可。
 *  注意 key 必须与页面上显示的**完整文字**一致（中间不要多空格）。
 * ============================================================ */
window.I18N = (function () {
  'use strict';

  var DICT = {
    /* 导航与页面标题 */
    '数据概览': 'Dashboard',
    '智能方案': 'Smart Plan',
    '广告位地图': 'Ad Slot Map',
    '智能排期': 'Scheduling',
    '排期日历': 'Calendar',
    '投放监控': 'Monitoring',
    '投放单管理': 'Orders',
    '自定义站点': 'Customize',

    /* 通用按钮 */
    '查看地图': 'Map',
    '开始排期': 'Start',
    '手动排期': 'Manual',
    '看资源分布': 'Resources',
    '查询档期': 'Check',
    '立即投放这段档期': 'Book this window',
    '在日历中查看': 'View in calendar',
    '选用': 'Use',
    '续投': 'Renew',
    '下架': 'Take down',
    '删除': 'Delete',
    '取消': 'Cancel',
    '看档期': 'Check',
    '新建投放': 'New order',
    '重置数据': 'Reset data',
    '进入监控': 'Open monitor',
    '去排期': 'Schedule',
    '生成投放方案': 'Generate plan',
    '恢复示例': 'Reset sample',
    '复制方案文本': 'Copy plan',
    '去投放单管理': 'Go to orders',
    '去投放单管理 ': 'Go to orders',

    /* 指标卡 */
    '广告位总数': 'Ad slots',
    '当前空闲': 'Available',
    '占用 / 预定': 'Occupied',
    '即时投放平均等待': 'Avg. wait',
    '预计花费': 'Est. cost',
    '预计总曝光': 'Est. reach',
    '覆盖线路': 'Routes',
    '预算结余': 'Remaining',
    '利用率': 'Utilization',
    '空闲天数': 'Idle days',

    /* 状态 */
    '投放中': 'Running',
    '待上线': 'Scheduled',
    '排队中': 'Queued',
    '已结束': 'Ended',
    '空闲': 'Free',
    '占用中': 'Occupied',
    '已预定': 'Booked',
    '档期可用': 'Available',
    '部分冲突': 'Partial',
    '档期已满': 'Full',

    /* 区块标题 */
    '广告位分布': 'Slot distribution',
    '即将释放': 'Releasing soon',
    '今日提醒': 'Today alerts',
    '推荐组合': 'Recommended mix',
    '决策依据': 'Why this plan',
    '风险与建议': 'Risks & tips',
    '投放需求': 'Campaign brief',
    '占用明细': 'Occupancy',
    '事件日志': 'Event log',
    '投放任务': 'Running tasks',
    '空闲窗口': 'Free windows',
    '广告位明细': 'Slot details',

    /* 表头 */
    '广告位': 'Slot',
    '线路 · 站点': 'Route · Station',
    '建议档期': 'Suggested window',
    '天数': 'Days',
    '单价': 'Price',
    '小计': 'Subtotal',
    '预计曝光': 'Est. reach',
    '推荐理由': 'Why',
    '状态': 'Status',
    '操作': 'Actions',
    '广告主': 'Advertiser',
    '档期': 'Window',
    '金额': 'Amount',

    /* 广告位类型 */
    '站厅灯箱': 'Hall lightbox',
    '通道贴': 'Corridor sticker',
    '包柱': 'Column wrap',
    '车厢看板': 'In-car panel',
    '屏蔽门贴': 'Platform door sticker',
    '电子屏': 'LED screen',

    /* 空状态与提示 */
    '全部广告位当前空闲': 'All slots are free',
    '暂无异常，排期运行正常': 'No alerts, all good',
    '暂无数据': 'No data',
    '在地图上选择站点，查看该站广告位': 'Pick a station on the map'
  };

  function translate(root) {
    if (!root || !window.CFG || CFG.value.lang !== 'en') return;
    if (!document.createTreeWalker) return;

    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);

    nodes.forEach(function (node) {
      var raw = node.nodeValue;
      var key = raw.trim();
      if (!key) return;
      var hit = DICT[key];
      if (hit) node.nodeValue = raw.replace(key, hit);
    });
  }

  return { translate: translate, DICT: DICT };
})();