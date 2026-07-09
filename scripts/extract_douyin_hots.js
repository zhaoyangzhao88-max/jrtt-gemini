#!/usr/bin/env node

/**
 * scripts / extract_douyin_hots.js
 *
 * 抖音热榜抓取器 — 支持多级降级数据源
 *
 * 用法：
 *   node scripts/extract_douyin_hots.js
 *
 * 数据源优先级：
 *   1. 抖音官方热榜 API（直连，稳定可靠）
 *   2. 韩小韩公开热榜 API（备用）
 *
 * 输出：
 *   analyses/douyin_hots.json — 前 10 热门话题（title / hot / url）
 *
 * 退出码：
 *   0 — 抓取成功
 *   1 — 所有数据源均失败
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ──────────────────────────────────────────────
// 1. 常量
// ──────────────────────────────────────────────
const OUTPUT_FILE = path.join(__dirname, '..', 'analyses', 'douyin_hots.json');
const CRAWLER_STATS_FILE = path.join(__dirname, '..', 'analyses', 'crawler_stats.json');
const TOP_N = 10;
const MIN_TOP1_HOT = 3_000_000;
const MAX_AGE_HOURS = 4;
const MAX_CONSECUTIVE_FAILURES = 5;
const MAX_DAILY_RUNS = 10;
const CIRCUIT_BREAKER_EXIT_CODE = 5;
// 动态获取当日标签，不再硬编码日期
const TODAY_LABEL = toDateLabel(new Date());
// 以下 TODAY_START/TODAY_END 保留供潜在用途使用，动态计算
const TODAY_START = new Date(`${TODAY_LABEL}T00:00:00+08:00`).getTime();
const TODAY_END = TODAY_START + 24 * 60 * 60 * 1000;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

// ──────────────────────────────────────────────
// 2. 工具函数
// ──────────────────────────────────────────────
function parseEnvFile(filePath) {
  const envVars = {};

  if (!fs.existsSync(filePath)) return envVars;

  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/u);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;

    const rawKey = line.slice(0, eqIndex).trim();
    let rawValue = line.slice(eqIndex + 1).trim();

    if (!rawKey || !/^[A-Za-z_][A-Za-z0-9_]*$/u.test(rawKey)) continue;

    const quote = rawValue[0];
    if (quote === '"' || quote === "'") {
      const closeIndex = rawValue.indexOf(quote, 1);
      rawValue = closeIndex >= 0 ? rawValue.slice(1, closeIndex) : rawValue.slice(1);
    } else {
      rawValue = rawValue.replace(/\s+#.*$/u, '').trim();
    }

    envVars[rawKey] = rawValue;
  }

  return envVars;
}

function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  const envVars = parseEnvFile(envPath);

  for (const [key, value] of Object.entries(envVars)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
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

function toDateLabel(date) {
  return toZhDateTime(date).slice(0, 10).replace(/\//gu, '-');
}

function todayLabel() {
  return toDateLabel(new Date());
}

function parseDate(value) {
  if (!value) return null;

  const raw = String(value).trim();
  if (!raw) return null;

  const timestamp = Number(raw);
  if (Number.isFinite(timestamp)) {
    const normalized = timestamp < 10_000_000_000 ? timestamp * 1000 : timestamp;
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed;

  const cnMatch = raw.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})[日T\s]*(\d{1,2})?:?(\d{1,2})?:?(\d{1,2})?/);
  if (cnMatch) {
    const [, year, month, day, hour = '0', minute = '0', second = '0'] = cnMatch;
    const parsedCn = new Date(`${year}-${month}-${day} ${hour}:${minute}:${second}+08:00`);
    if (!Number.isNaN(parsedCn.getTime())) return parsedCn;
  }

  return null;
}

function normalizeHot(value) {
  if (value === undefined || value === null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  const raw = String(value).trim().replace(/,/g, '');
  if (!raw) return 0;

  const unitMatch = raw.match(/^([0-9.]+)\s*(万|亿|w|W)?$/u);
  if (!unitMatch) return 0;

  const number = Number(unitMatch[1]);
  if (!Number.isFinite(number)) return 0;

  const unit = unitMatch[2] || '';
  if (unit === '亿') return number * 100_000_000;
  if (unit === '万' || unit.toLowerCase() === 'w') return number * 10_000;
  return number;
}

function extractUpdateTime(data) {
  const candidates = [];

  function walk(value) {
    if (!value || typeof value !== 'object') return;

    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }

    for (const [key, itemValue] of Object.entries(value)) {
      if (/update[_-]?time|updateTime|publish[_-]?time|publishTime|date/i.test(key)) {
        candidates.push(itemValue);
      }
      walk(itemValue);
    }
  }

  walk(data);

  for (const candidate of candidates) {
    const parsed = parseDate(candidate);
    if (parsed) return parsed;
  }

  return null;
}

function evaluateFreshness(responseDate, updateTime) {
  const now = new Date();
  const date = parseDate(responseDate) || updateTime;
  const label = date ? toDateLabel(date) : '';
  const isToday = label === TODAY_LABEL;
  const lagMs = date ? Math.max(0, now.getTime() - date.getTime()) : null;
  const lagHours = lagMs === null ? null : Math.floor(lagMs / (60 * 60 * 1000));
  const isFresh = Boolean(date && isToday && lagMs !== null && lagMs <= MAX_AGE_HOURS * 60 * 60 * 1000);

  return {
    checkedAt: toZhDateTime(now),
    expectedDate: TODAY_LABEL,
    detectedDate: label || null,
    source: updateTime ? 'update_time' : responseDate ? 'header_date' : null,
    isToday,
    lagHours,
    isFresh,
    rawDate: date ? date.toISOString() : null,
  };
}

function printFreshnessWarning(source, freshness) {
  if (!freshness.detectedDate) {
    console.log(color('yellow', `⚠️  [Freshness] ${source} 未返回 update_time 或 Date Header，无法确认今日数据，进入降级。`));
    return;
  }

  if (!freshness.isToday) {
    console.log(color('yellow', `⚠️  [Freshness] ${source} 数据日期为 ${freshness.detectedDate}，不属于 ${TODAY_LABEL}，进入降级。`));
    return;
  }

  if (freshness.lagHours > MAX_AGE_HOURS) {
    console.log(color('yellow', `⚠️  [Freshness] ${source} 已落后约 ${freshness.lagHours} 小时（阈值 ${MAX_AGE_HOURS} 小时），进入降级。`));
  }
}

function validateTraffic(result, freshness) {
  if (!Array.isArray(result) || result.length < TOP_N) {
    return { ok: false, reason: `有效话题不足 ${TOP_N} 条` };
  }

  const topHot = normalizeHot(result[0].hot);
  if (topHot < MIN_TOP1_HOT) {
    return { ok: false, reason: `Top 1 热度 ${topHot.toLocaleString('zh-CN')} 低于 ${MIN_TOP1_HOT.toLocaleString('zh-CN')}` };
  }

  if (!freshness || !freshness.isFresh) {
    return { ok: false, reason: '新鲜度校验未通过' };
  }

  return { ok: true, reason: 'freshness + heat gate passed' };
}

function color(name, text) {
  const colors = {
    cyan: '\x1b[36m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    reset: '\x1b[0m',
  };
  return `${colors[name] || ''}${text}${colors.reset}`;
}

function loadCrawlerStats() {
  if (!fs.existsSync(CRAWLER_STATS_FILE)) {
    return {
      last_run_date: todayLabel(),
      daily_runs_count: 0,
      consecutive_failures: 0,
      updated_at: new Date().toISOString(),
    };
  }

  try {
    const saved = JSON.parse(fs.readFileSync(CRAWLER_STATS_FILE, 'utf8'));
    const lastRunDate = typeof saved.last_run_date === 'string' ? saved.last_run_date : todayLabel();
    const dailyRunsCount = Number.isFinite(Number(saved.daily_runs_count)) && Number(saved.daily_runs_count) >= 0 ? Math.floor(Number(saved.daily_runs_count)) : 0;
    const consecutiveFailures = Number.isFinite(Number(saved.consecutive_failures)) && Number(saved.consecutive_failures) >= 0 ? Math.floor(Number(saved.consecutive_failures)) : 0;

    return {
      last_run_date: lastRunDate,
      daily_runs_count: dailyRunsCount,
      consecutive_failures: consecutiveFailures,
      updated_at: typeof saved.updated_at === 'string' ? saved.updated_at : new Date().toISOString(),
    };
  } catch (error) {
    console.log(color('yellow', `⚠️  [Circuit Breaker] 无法解析 ${path.relative(__dirname, CRAWLER_STATS_FILE)}：${error.message}，使用健康默认值。`));
    return {
      last_run_date: todayLabel(),
      daily_runs_count: 0,
      consecutive_failures: 0,
      updated_at: new Date().toISOString(),
    };
  }
}

function saveCrawlerStats(stats) {
  const outputDir = path.dirname(CRAWLER_STATS_FILE);
  fs.mkdirSync(outputDir, { recursive: true });

  const next = {
    ...stats,
    updated_at: new Date().toISOString(),
  };

  const tempFile = `${CRAWLER_STATS_FILE}.tmp`;
  fs.writeFileSync(tempFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  fs.renameSync(tempFile, CRAWLER_STATS_FILE);

  return next;
}

function checkConsecutiveFailureBreaker(stats = loadCrawlerStats()) {
  if (stats.consecutive_failures >= MAX_CONSECUTIVE_FAILURES) {
    console.error(color('red', '🚨 [CIRCUIT BREAKER] 监测总线已连续失败 5 次！启动连续失败安全熔断，强制锁定管道防止重复请求烧费！'));
    process.exit(CIRCUIT_BREAKER_EXIT_CODE);
  }
}

function checkDailyQuotaBreaker(stats = loadCrawlerStats()) {
  if (stats.last_run_date === todayLabel() && stats.daily_runs_count >= MAX_DAILY_RUNS) {
    console.error(color('red', '🚨 [CIRCUIT BREAKER] 本日运行已达安全次数上限 (10次)！启动额度安全熔断，锁定后台管道防止过度扣费！'));
    process.exit(CIRCUIT_BREAKER_EXIT_CODE);
  }
}

function recordCrawlerFailure(reason) {
  const stats = loadCrawlerStats();
  const next = {
    ...stats,
    consecutive_failures: stats.consecutive_failures + 1,
  };

  saveCrawlerStats(next);

  if (next.consecutive_failures >= MAX_CONSECUTIVE_FAILURES) {
    console.error(color('red', '🚨 [CIRCUIT BREAKER] 监测总线已连续失败 5 次！启动连续失败安全熔断，强制锁定管道防止重复请求烧费！'));
    process.exit(CIRCUIT_BREAKER_EXIT_CODE);
  }

  console.log(color('yellow', `⚠️  [Circuit Breaker] 本次抓取失败：${reason}；连续失败 ${next.consecutive_failures}/${MAX_CONSECUTIVE_FAILURES}。`));
}

function recordCrawlerSuccess() {
  const stats = loadCrawlerStats();
  const currentLabel = todayLabel();
  const isNewDay = stats.last_run_date !== currentLabel;

  return saveCrawlerStats({
    ...stats,
    last_run_date: currentLabel,
    daily_runs_count: isNewDay ? 1 : stats.daily_runs_count + 1,
    consecutive_failures: 0,
  });
}

// ──────────────────────────────────────────────
// 3. 数据源定义
// ──────────────────────────────────────────────
/**
 * 数据源 1：抖音官方热榜 API（使用原生 fetch）
 * 返回结构：{ data: { word_list: [ { word, hot_value, ... } ] } }
 */
async function fetchFromDouyin() {
  console.log('  [Source 1] 抖音官方热榜 API ...');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch('https://www.douyin.com/aweme/v1/hot/search/list/', {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        'Referer': 'https://www.douyin.com/',
        'Accept': 'application/json',
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const items = data?.data?.word_list;

    if (!Array.isArray(items) || items.length === 0) throw new Error('返回数据为空');

    const result = items.slice(0, TOP_N).map((x, i) => ({
      rank: i + 1,
      title: x.word || '',
      hot: x.hot_value || 0,
      url: 'https://www.douyin.com/search/' + encodeURIComponent(x.word || ''),
    }));

    const freshness = evaluateFreshness(response.headers.get('date'), extractUpdateTime(data));

    return { result, source: '抖音官方热榜 API', freshness };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

/**
 * 数据源 2：韩小韩公开热榜 API
 * 返回结构：{ success: true, data: [ { title, hot, url, ... } ] }
 */
async function fetchFromVvhan() {
  console.log('  [Source 2] 韩小韩公开热榜 API ...');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch('https://api.vvhan.com/api/hotlist?type=douyin', {
      signal: controller.signal,
      headers: {
        'User-Agent': UA,
        'Accept': 'application/json',
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    const items = data?.data;

    if (!Array.isArray(items) || items.length === 0) throw new Error('返回数据为空');

    const result = items.slice(0, TOP_N).map((item, index) => ({
      rank: index + 1,
      title: item.title || item.word || '(未知话题)',
      hot: item.hot || item.hotValue || item.hot_value || 0,
      url: item.url || item.mobileUrl || '',
    }));

    const freshness = evaluateFreshness(response.headers.get('date'), extractUpdateTime(data));

    return { result, source: '韩小韩热榜 API (douyin)', freshness };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

async function fetchWithValidation(fetcher) {
  const { result, source, freshness } = await fetcher();
  const validation = validateTraffic(result, freshness);

  if (!validation.ok) {
    printFreshnessWarning(source, freshness);
    const topHot = normalizeHot(result?.[0]?.hot);
    if (topHot < MIN_TOP1_HOT) {
      console.log(color('yellow', `⚠️  [Heat Gate] ${source} Top 1 热度 ${topHot.toLocaleString('zh-CN')} 低于 ${MIN_TOP1_HOT.toLocaleString('zh-CN')}，进入降级。`));
    } else {
      console.log(color('yellow', `⚠️  [Traffic Gate] ${source} 未通过流量真实性阀门：${validation.reason}。`));
    }
    return null;
  }

  return { result, source, freshness };
}

// ──────────────────────────────────────────────
// 4. 主流程：依次尝试数据源
// ──────────────────────────────────────────────
async function main() {
  loadEnv();

  const stats = loadCrawlerStats();
  checkConsecutiveFailureBreaker(stats);
  checkDailyQuotaBreaker(stats);

  console.log('');
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║   🔥 抖音热榜抓取器                           ║');
  console.log('╚══════════════════════════════════════════════╝');
  console.log(`  校验时间：${toZhDateTime()}`);
  console.log(`  新鲜度目标：${TODAY_LABEL} 当日数据，落后 ≤ ${MAX_AGE_HOURS} 小时`);
  console.log(`  热度阀门：Top 1 hot ≥ ${MIN_TOP1_HOT.toLocaleString('zh-CN')}\n`);

  let topItems = null;
  let sourceUsed = null;
  let freshnessUsed = null;
  const failures = [];

  // ── Source 1: 抖音官方 ──
  try {
    const validated = await fetchWithValidation(fetchFromDouyin);
    if (validated) {
      topItems = validated.result;
      sourceUsed = validated.source;
      freshnessUsed = validated.freshness;
    } else {
      recordCrawlerFailure('抖音官方热榜 API 未通过流量阀门');
      failures.push('抖音官方热榜 API 未通过流量阀门');
    }
  } catch (err) {
    console.log(`    ✗ 失败：${err.message}`);
    recordCrawlerFailure(`抖音官方热榜 API：${err.message}`);
    failures.push(`抖音官方热榜 API：${err.message}`);
  }

  // ── Source 2: 韩小韩（备用） ──
  if (!topItems) {
    try {
      const validated = await fetchWithValidation(fetchFromVvhan);
      if (validated) {
        topItems = validated.result;
        sourceUsed = validated.source;
        freshnessUsed = validated.freshness;
      } else {
        recordCrawlerFailure('韩小韩公开热榜 API 未通过流量阀门');
        failures.push('韩小韩公开热榜 API 未通过流量阀门');
      }
    } catch (err) {
      console.log(`    ✗ 失败：${err.message}`);
      recordCrawlerFailure(`韩小韩公开热榜 API：${err.message}`);
      failures.push(`韩小韩公开热榜 API：${err.message}`);
    }
  }

  // ── 全部失败 ──
  if (!topItems) {
    console.error('\n✗ [extract_douyin_hots] 所有数据源均不可用或流量阀门未通过');
    for (const failure of failures) {
      console.error(color('yellow', `  - ${failure}`));
    }
    process.exit(1);
  }

  console.log(`\n✓ [Traffic Gate] ${sourceUsed} 通过新鲜度 + 热度双重阀门（Top 1 热度 ${normalizeHot(topItems[0].hot).toLocaleString('zh-CN')}）`);
  console.log(`  ✓ 数据源：${sourceUsed}（获取 ${topItems.length} 条）`);

  // ── 确保输出目录存在 ──
  const outputDir = path.dirname(OUTPUT_FILE);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // ── 写入 JSON ──
  const output = {
    source: sourceUsed,
    fetchedAt: new Date().toISOString(),
    check_time: toZhDateTime(),
    traffic_verified: true,
    verification: {
      today: TODAY_LABEL,
      max_age_hours: MAX_AGE_HOURS,
      min_top1_hot: MIN_TOP1_HOT,
      freshness: freshnessUsed,
    },
    total: topItems.length,
    data: topItems,
  };

  try {
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2), 'utf8');
  } catch (err) {
    recordCrawlerFailure(`写入 ${path.relative(__dirname, OUTPUT_FILE)} 失败：${err.message}`);
    process.exit(1);
  }

  recordCrawlerSuccess();

  // ── 终端摘要 ──
  console.log('\n──────────────────────────────────────────────');
  console.log(`  📊 前 ${TOP_N} 条抖音热门话题：`);
  console.log('──────────────────────────────────────────────');
  for (const item of topItems) {
    const hotStr = typeof item.hot === 'number' ? item.hot.toLocaleString() : item.hot;
    console.log(`  ${String(item.rank).padStart(2)}. ${item.title}  (热度: ${hotStr})`);
  }
  console.log('──────────────────────────────────────────────');
  console.log(`\n✓ [extract_douyin_hots] 已写入：analyses/douyin_hots.json\n`);
  process.exit(0);
}

// ──────────────────────────────────────────────
// 5. 全局异常兜底
// ──────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error(`\n✗ [extract_douyin_hots] 未捕获异常：${err.message}`);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error(`\n✗ [extract_douyin_hots] 未处理的 Promise 拒绝：${reason}`);
  process.exit(1);
});

// ──────────────────────────────────────────────
// 6. 启动
// ──────────────────────────────────────────────
if (require.main === module) {
  main();
}

module.exports = {
  TODAY_LABEL,
  MIN_TOP1_HOT,
  MAX_AGE_HOURS,
  parseDate,
  normalizeHot,
  extractUpdateTime,
  evaluateFreshness,
  validateTraffic,
  loadCrawlerStats,
  saveCrawlerStats,
  checkConsecutiveFailureBreaker,
  checkDailyQuotaBreaker,
  recordCrawlerFailure,
  recordCrawlerSuccess,
  fetchFromDouyin,
  fetchFromVvhan,
};
