#!/usr/bin/env node

/**
 * scripts / monitor_hots.js
 *
 * 抖音热榜实时监控器 — 每次启动先拉取最新热榜，再与上一次基线做 Top 5 差分。
 *
 * 流程：
 *   1. 直接调用 node scripts/extract_douyin_hots.js，确保数据新鲜且通过流量核验。
 *   2. 读取 analyses/previous_douyin_hots.json。
 *   3. 首次运行：复制当前热榜为基线，输出 [INIT] 后以 0 退出。
 *   4. 后续运行：对比当前 Top 5，检测全新空降与热度狂飙百万级话题。
 *   5. 无论是否告警，最终都用当前热榜覆盖基线，供下一次 /loop 调度使用。
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { normalizeHot } = require('./extract_douyin_hots');

const ROOT_DIR = path.resolve(__dirname, '..');
const EXTRACTOR_FILE = path.join(__dirname, 'extract_douyin_hots.js');
const DOUYIN_HOTS_FILE = path.join(ROOT_DIR, 'analyses', 'douyin_hots.json');
const PREVIOUS_FILE = path.join(ROOT_DIR, 'analyses', 'previous_douyin_hots.json');
const TOP_N = 5;
const SURGE_THRESHOLD = 1_000_000;

function color(name, text) {
  const colors = {
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    reset: '\x1b[0m',
  };
  return `${colors[name] || ''}${text}${colors.reset}`;
}

function toZhDateTime(date = new Date()) {
  return date.toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).replace(/\//gu, '-');
}

function timestamp() {
  return `[${toZhDateTime()}]`;
}

function ensureAnalysesDir() {
  const dir = path.dirname(PREVIOUS_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJsonFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(content);
}

function normalizeTitle(title) {
  return String(title || '').trim().replace(/\s+/gu, '');
}

function normalizeHotItem(item) {
  return {
    rank: Number(item.rank) || 0,
    title: normalizeTitle(item.title),
    hot: normalizeHot(item.hot),
    url: item.url || '',
  };
}

function fetchFreshDouyinHots() {
  const result = spawnSync(process.execPath, [EXTRACTOR_FILE], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(color('red', `✗ [monitor_hots] 启动热榜抓取器失败：${result.error.message}`));
    process.exit(1);
  }

  if (result.status !== 0) {
    const exitCode = typeof result.status === 'number' ? result.status : 1;
    console.error(color('red', `✗ [monitor_hots] 热榜抓取器退出，状态码：${exitCode}`));
    process.exit(exitCode);
  }

  if (!fs.existsSync(DOUYIN_HOTS_FILE)) {
    console.error(color('red', `✗ [monitor_hots] 未找到抓取结果：${path.relative(ROOT_DIR, DOUYIN_HOTS_FILE)}`));
    process.exit(1);
  }

  return readJsonFile(DOUYIN_HOTS_FILE);
}

function validateHotPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('热榜 JSON 根节点不是对象');
  }

  if (!Array.isArray(payload.data) || payload.data.length < TOP_N) {
    throw new Error(`有效话题不足 ${TOP_N} 条`);
  }

  if (payload.traffic_verified !== true) {
    throw new Error('热榜数据未标记为 traffic_verified');
  }
}

function getTopFive(payload) {
  return payload.data.slice(0, TOP_N).map(normalizeHotItem);
}

function buildHistoryMap(historyItems) {
  const map = new Map();

  for (const item of historyItems) {
    const normalized = normalizeHotItem(item);
    if (!normalized.title) continue;
    map.set(normalized.title, normalized);
  }

  return map;
}

function analyzeDiff(currentItems, historyItems) {
  const historyMap = buildHistoryMap(historyItems);
  const alerts = [];

  for (const current of currentItems) {
    if (!current.title) continue;

    const previous = historyMap.get(current.title);
    if (!previous) {
      alerts.push({
        title: current.title,
        hot: current.hot,
        surge: current.hot,
        reason: '全新空降 Top 5',
      });
      continue;
    }

    const surge = current.hot - previous.hot;
    if (surge > SURGE_THRESHOLD) {
      alerts.push({
        title: current.title,
        hot: current.hot,
        surge,
        reason: '热度狂飙百万',
      });
    }
  }

  return alerts;
}

function persistBaseline(payload) {
  ensureAnalysesDir();
  fs.writeFileSync(PREVIOUS_FILE, JSON.stringify(payload, null, 2), 'utf8');
}

function printInfo() {
  console.log(color('green', `[INFO] ${timestamp()} 热点大盘平稳，未检测到突发高价值流量话题。`));
}

function printAlert(alert) {
  const hot = Number(alert.hot).toLocaleString('zh-CN');
  const surge = Number(alert.surge).toLocaleString('zh-CN');
  console.log(color('red', `[ALERT] ${timestamp()} 检测到爆发级新话题："${alert.title}" (最新热度: ${hot}, 单次狂飙: ${surge})！符合头条平台流量扶持模型，推荐立刻撰写！`));
  if (alert.reason) {
    console.log(color('dim', `       触发原因：${alert.reason}`));
  }
}

function main() {
  const payload = fetchFreshDouyinHots();
  validateHotPayload(payload);

  if (!fs.existsSync(PREVIOUS_FILE)) {
    persistBaseline(payload);
    console.log(color('green', '[INIT] 首次运行，已成功建立初始流量监测基线。'));
    process.exit(0);
  }

  let historyPayload;
  try {
    historyPayload = readJsonFile(PREVIOUS_FILE);
  } catch (error) {
    console.error(color('yellow', `⚠️  [monitor_hots] 历史基线解析失败，已重新建立基线：${error.message}`));
    persistBaseline(payload);
    console.log(color('green', '[INIT] 历史基线不可用，已成功重建初始流量监测基线。'));
    process.exit(0);
  }

  const currentItems = getTopFive(payload);
  const historyItems = Array.isArray(historyPayload.data) ? historyPayload.data : [];
  const alerts = analyzeDiff(currentItems, historyItems);

  if (alerts.length === 0) {
    printInfo();
    persistBaseline(payload);
    process.exit(0);
  }

  for (const alert of alerts) {
    printAlert(alert);
  }
  persistBaseline(payload);
  process.exit(3);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(color('red', `✗ [monitor_hots] 未捕获异常：${error.message}`));
    process.exit(1);
  }
}

process.on('uncaughtException', (error) => {
  console.error(color('red', `✗ [monitor_hots] 未捕获异常：${error.message}`));
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error(color('red', `✗ [monitor_hots] 未处理的 Promise 拒绝：${reason}`));
  process.exit(1);
});

module.exports = {
  TOP_N,
  SURGE_THRESHOLD,
  normalizeTitle,
  normalizeHotItem,
  analyzeDiff,
};
