#!/usr/bin/env node
'use strict';

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ROOT_DIR = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(ROOT_DIR, 'scripts');
const ANALYSES_DIR = path.join(ROOT_DIR, 'analyses');
const SCRAPED_SOURCE_FILE = path.join(ANALYSES_DIR, 'scraped_source.txt');
const DOUYIN_HOTS_FILE = path.join(ANALYSES_DIR, 'douyin_hots.json');
const HOTSPOT_CARD_FILE = path.join(ANALYSES_DIR, 'hotspot_research_card.md');
const PIPELINE_STATE_FILE = path.join(ANALYSES_DIR, 'pipeline_state.json');
const AGENT1_REPORT_FILE = path.join(ANALYSES_DIR, 'agent1_output.md');
const AGENT2_REPORT_FILE = path.join(ANALYSES_DIR, 'agent2_output.md');
const QUALITY_REPORT_FILE = path.join(ANALYSES_DIR, 'test-agent4-quality-report.md');
const TAVILY_SEARCH_URL = 'https://api.tavily.com/search';

const DEFAULT_PIPELINE_STATE = {
  mode: '未选择',
  material_card: null,
  material_card_type: null,
  selected_angle: null,
  selected_word_count: 1500,
  selected_tone: '微软雅黑泥土大白话',
  selected_title: null,
  quality_action: null,
};

const PAUSE_POINT_ALIASES = {
  direction: 'direction',
  direction1: 'direction',
  '1': 'direction',
  pause1: 'direction',
  topic: 'direction',
  title: 'title',
  title2: 'title',
  '2': 'title',
  pause2: 'title',
  quality: 'quality',
  final: 'quality',
  quality3: 'quality',
  '3': 'quality',
  pause3: 'quality',
};

let nonInteractiveLines = null;
let nonInteractiveCursor = 0;

const COLORS = {
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  reset: '\x1b[0m',
};

function color(name, text) {
  return `${COLORS[name] || ''}${text}${COLORS.reset}`;
}

function printHeader(title, subtitle) {
  console.log('');
  console.log('╔══════════════════════════════════════════════╗');
  console.log(`║   ${title}`);
  console.log('╚══════════════════════════════════════════════╝');
  if (subtitle) {
    console.log(color('dim', subtitle));
  }
  console.log('');
}

function printUsage() {
  console.log(`
用法：
  node scripts/orchestrator.js <url>
  node scripts/orchestrator.js --hot
  node scripts/orchestrator.js --douyin
  node scripts/orchestrator.js --long
  node scripts/orchestrator.js --pause direction
  node scripts/orchestrator.js --pause title
  node scripts/orchestrator.js --pause quality
  node scripts/orchestrator.js --resume
  node scripts/orchestrator.js

模式：
  URL 参数        → URL 模式：抓取指定网页并装配 scraped_source.txt
  --hot/--douyin  → 抖音热搜模式：Top 10 热榜 → 10 选 1 → 防幻觉信源透明打印 → Tavily 深度研究
  --long          → 长文录入模式：直接粘贴原始参考素材 / 草稿文本
  --pause 1/2/3   → 精准进入暂停点 1 定方向 / 2 定标题 / 3 定终稿
  --resume        → 读取 pipeline_state.json，自动恢复并完成未完成暂停点
  无参数          → 交互菜单：选择 URL 模式、抖音热搜模式或长文录入模式，并按报告状态进入未完成暂停点
`);
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function createReadlineInterface() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: Boolean(process.stdin.isTTY),
  });
}

function readNonInteractiveLines() {
  if (process.stdin.isTTY) return null;
  if (nonInteractiveLines !== null) return nonInteractiveLines;

  const buffer = fs.readFileSync(0, 'utf8');
  nonInteractiveLines = buffer
    .split(/\r?\n/u)
    .map((line) => line.trim());
  nonInteractiveCursor = 0;

  return nonInteractiveLines;
}

function readNextNonInteractiveLine(defaultValue) {
  const lines = readNonInteractiveLines();
  if (!lines || nonInteractiveCursor >= lines.length) return defaultValue;

  const line = lines[nonInteractiveCursor];
  nonInteractiveCursor += 1;
  return line || defaultValue;
}

function askChoice(rl, promptText, choices, validChoices = ['1', '2']) {
  console.log('');
  for (const choice of choices) {
    console.log(choice);
  }
  console.log('');

  return new Promise((resolve) => {
    const ask = () => {
      rl.question(promptText, (answer) => {
        const normalized = String(answer || '').trim();

        if (validChoices.includes(normalized)) {
          resolve(normalized);
          return;
        }

        if (normalized.toLowerCase() === 'q' || normalized.toLowerCase() === 'quit') {
          console.log(color('yellow', '🚪 已退出中央管线调度器。'));
          process.exit(0);
        }

        console.log(color('yellow', `⚠️  请输入 ${validChoices.join(' / ')}；输入 Q 可退出。`));
        ask();
      });
    };

    ask();
  });
}

function askText(rl, promptText) {
  return new Promise((resolve) => {
    rl.question(promptText, (answer) => {
      const normalized = String(answer || '').trim();
      if (!normalized || normalized.toLowerCase() === 'q' || normalized.toLowerCase() === 'quit') {
        console.log(color('yellow', '🚪 已退出中央管线调度器。'));
        process.exit(0);
      }
      resolve(normalized);
    });
  });
}

function resolveNodeExecutable() {
  if (process.env.NODE_RUNTIME) return process.env.NODE_RUNTIME;
  if (fs.existsSync(process.execPath)) return process.execPath;
  if (fs.existsSync('C:/nvm4w/nodejs/node.exe')) return 'C:/nvm4w/nodejs/node.exe';
  if (fs.existsSync('/c/nvm4w/nodejs/node')) return '/c/nvm4w/nodejs/node';
  return 'node';
}

function runScript(scriptName, args = [], options = {}) {
  const scriptPath = path.join(SCRIPTS_DIR, scriptName);
  const nodeExecutable = resolveNodeExecutable();
  const { stdio = 'inherit', timeout = 10 * 60 * 1000 } = options;

  console.log('');
  console.log('──────────────────────────────────────────────');
  console.log(`▶️  启动子管线：node scripts/${scriptName}${args.length ? ` ${args.join(' ')}` : ''}`);
  console.log('──────────────────────────────────────────────');

  const result = spawnSync(nodeExecutable, [scriptPath, ...args], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    stdio,
    timeout,
  });

  if (result.error) {
    console.error(color('red', `✗ [orchestrator] 子进程启动失败：${result.error.message}`));
    return { status: 1, signal: null };
  }

  if (result.signal) {
    console.error(color('red', `✗ [orchestrator] 子进程被信号终止：${result.signal}`));
    return { status: null, signal: result.signal };
  }

  return { status: result.status ?? 1, signal: null };
}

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
  const envPath = path.join(ROOT_DIR, '.env');
  const envVars = parseEnvFile(envPath);

  for (const [key, value] of Object.entries(envVars)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function loadTavilyApiKey() {
  loadEnv();
  return process.env.TAVILY_API_KEY;
}

function readJsonFile(filePath, fallback = {}) {
  if (!fs.existsSync(filePath)) return fallback;

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    console.error(color('yellow', `⚠️  [orchestrator] 无法解析 JSON 文件 ${path.relative(ROOT_DIR, filePath)}：${error.message}`));
    return fallback;
  }
}

function loadPipelineState() {
  const saved = readJsonFile(PIPELINE_STATE_FILE, {});
  return {
    ...DEFAULT_PIPELINE_STATE,
    ...saved,
  };
}

function savePipelineState(patch = {}) {
  fs.mkdirSync(ANALYSES_DIR, { recursive: true });

  const current = loadPipelineState();
  const next = {
    ...current,
    ...patch,
    updated_at: new Date().toISOString(),
  };

  const tempFile = `${PIPELINE_STATE_FILE}.tmp`;
  fs.writeFileSync(tempFile, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  fs.renameSync(tempFile, PIPELINE_STATE_FILE);

  return next;
}

function updatePipelineState(patch) {
  return savePipelineState(patch);
}

function relativeToRoot(filePath) {
  return path.relative(ROOT_DIR, filePath);
}

function printJsonPanel(title, rows) {
  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log(`║   ${title}`);
  console.log('╠════════════════════════════════════════════════════════════╣');

  for (const [key, value] of rows) {
    const label = key.padEnd(24);
    const text = String(value ?? '').slice(0, 48).padEnd(48);
    console.log(`║   ${label}${text} ║`);
  }

  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');
}

function printRestoredState(state) {
  const rows = [
    ['当前模式', state.mode],
    ['素材卡路径', state.material_card ? relativeToRoot(state.material_card) : '(未记录)'],
    ['写作角度', state.selected_angle || '(未选择)'],
    ['目标字数', state.selected_word_count || '(未选择)'],
    ['写作语气', state.selected_tone || '(未选择)'],
    ['主标题', state.selected_title || '(未选择)'],
    ['质检决策', state.quality_action || '(未选择)'],
  ];

  console.log(color('cyan', '📌 已读取 analyses/pipeline_state.json，恢复上次管线上下文：'));
  printJsonPanel('🧭 Pipeline State Resume', rows);
}

function getPausePointName(stage) {
  if (stage === 'direction') return '暂停点 1「定方向」';
  if (stage === 'title') return '暂停点 2「定标题」';
  if (stage === 'quality') return '暂停点 3「定终稿」';
  return stage;
}

function getPausePointReportPath(stage) {
  if (stage === 'direction') return AGENT1_REPORT_FILE;
  if (stage === 'title') return AGENT2_REPORT_FILE;
  if (stage === 'quality') return QUALITY_REPORT_FILE;
  return null;
}

function requireReport(stage) {
  const reportPath = getPausePointReportPath(stage);
  if (!reportPath || !fs.existsSync(reportPath)) {
    console.error(color('red', `✗ [orchestrator] ${getPausePointName(stage)} 缺少报告文件：${relativeToRoot(reportPath)}`));
    console.error(color('yellow', '提示：可先创建 mock 文件，或运行上游 Agent 脚本生成报告。'));
    process.exit(1);
  }

  return reportPath;
}

function printMarkdownReport(title, subtitle, filePath) {
  const content = fs.readFileSync(filePath, 'utf8').trim();

  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log(`║   ${title}`);
  if (subtitle) {
    console.log(`║   ${subtitle}`);
  }
  console.log(`║   来源：${relativeToRoot(filePath).padEnd(45)} ║`);
  console.log('╠════════════════════════════════════════════════════════════╣');

  const lines = content.split(/\r?\n/u);
  for (const line of lines) {
    const safeLine = line || ' ';
    console.log(`║   ${safeLine.slice(0, 52).padEnd(52)} ║`);
  }

  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');
}

function normalizeAngle(input) {
  const normalized = String(input || '').trim().toUpperCase();
  if (!normalized) return 'A';
  if (['A', 'B', 'C'].includes(normalized)) return normalized;
  return null;
}

function normalizeWordCount(input) {
  const raw = String(input || '').trim();
  if (!raw) return 1500;

  const number = Number(raw.replace(/[，,]/gu, ''));
  if (!Number.isFinite(number) || number <= 0) return null;
  return Math.round(number);
}

function normalizeTone(input) {
  const raw = String(input || '').trim();
  if (!raw) return '微软雅黑泥土大白话';
  return raw;
}

function parseQualityScores(content) {
  const scores = {
    fatal: null,
    core: null,
    bonus: null,
  };

  const patterns = [
    { key: 'fatal', label: '致命层' },
    { key: 'core', label: '核心层' },
    { key: 'bonus', label: '加分层' },
  ];

  const extractSection = (label) => {
    const start = content.indexOf(label);
    if (start === -1) return '';

    const nextIndexes = patterns
      .map((item) => item.label)
      .filter((itemLabel) => itemLabel !== label)
      .map((itemLabel) => content.indexOf(itemLabel, start + label.length))
      .filter((index) => index >= 0)
      .sort((a, b) => a - b);

    const end = nextIndexes[0] ?? content.length;
    return content.slice(start, end);
  };

  const extractRatio = (section) => {
    const summary = section.match(/综合\s*[:：]?\s*(?:通过\s*)?(\d+)\s*\/\s*(\d+)/iu);
    if (summary) return { score: Number(summary[1]), max: Number(summary[2]), text: summary[0] };

    const gated = section.match(/[≥≤]?\s*(\d+)\s*\/\s*(\d+)/u);
    if (gated) return { score: Number(gated[1]), max: Number(gated[2]), text: gated[0] };

    return null;
  };

  for (const { key, label } of patterns) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const explicitScoreRegex = new RegExp(`${escaped}\\s*(?:得分|评分|分数|score)\\s*[:：=]\\s*([0-9]+(?:\\.[0-9]+)?)`, 'iu');
    const ratioRegex = new RegExp(`${escaped}\\s*(?:得分|评分|分数|score)?\\s*[:：=]?\\s*([0-9]+(?:\\.[0-9]+)?)\\s*(?:/|分|满分)\\s*([0-9]+)?`, 'iu');
    const match = content.match(explicitScoreRegex) || content.match(ratioRegex);
    const section = extractSection(label);
    const fallback = extractRatio(section);
    const fatalHasStatus = key === 'fatal' && /失败|未通过|不通过|全部通过|全部达标|通过所有/iu.test(section);

    if (match || fallback || fatalHasStatus) {
      const parsed = match
        ? { score: Number(match[1]), max: match[2] ? Number(match[2]) : null, text: match[0] }
        : fallback;

      const section = extractSection(label);
      if (key === 'fatal' && /失败|未通过|不通过/iu.test(section)) {
        const failureMatch = section.match(/(\d+)\s*(?:项失败|失败|未通过)/iu);
        if (failureMatch && !match) {
          const failures = Number(failureMatch[1]);
          scores[key] = {
            label,
            score: Math.max(0, 100 - failures * 20),
            max: 100,
            text: failureMatch[0],
          };
          continue;
        }
      }
      if (key === 'fatal' && !match && /全部通过|全部达标|通过所有/iu.test(section)) {
        scores[key] = {
          label,
          score: 100,
          max: 100,
          text: '致命层全部通过',
        };
        continue;
      }

      scores[key] = {
        label,
        score: parsed.score,
        max: parsed.max,
        text: parsed.text,
      };
    }
  }

  return scores;
}

function printQualityScores(scores) {
  const rows = [
    ['致命层得分', scores.fatal ? `${scores.fatal.score}${scores.fatal.max ? `/${scores.fatal.max}` : ''}` : '(未解析)'],
    ['核心层得分', scores.core ? `${scores.core.score}${scores.core.max ? `/${scores.core.max}` : ''}` : '(未解析)'],
    ['加分层得分', scores.bonus ? `${scores.bonus.score}${scores.bonus.max ? `/${scores.bonus.max}` : ''}` : '(未解析)'],
  ];

  printJsonPanel('🧪 Agent #4 三层质检得分', rows);
}

function parseTitleCandidates(content) {
  const candidates = [];
  const seen = new Set();

  const addCandidate = (title) => {
    const cleaned = String(title || '')
      .replace(/^[\s*#>\-–—]+/u, '')
      .replace(/[:：]\s*$/, '')
      .trim();

    if (!cleaned) return;
    if (/^(请输入|请选择|提示|说明|备注|AI|Agent|推荐|备选|标题池)/iu.test(cleaned)) return;

    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;

    seen.add(key);
    candidates.push(cleaned);
  };

  const numberedPattern = /^\s*(?:[★⭐🏆]?\s*)?([123])[\.,、)]\s*(.+)$/u;
  const labeledPattern = /^\s*(?:标题|备选标题|候选标题|推荐标题|AI推荐)?\s*([123])\s*[:：]?\s*(.+)$/u;

  for (const line of content.split(/\r?\n/u)) {
    let match = line.match(numberedPattern);
    if (!match) match = line.match(labeledPattern);
    if (match) {
      addCandidate(match[2]);
      continue;
    }

    const simpleMatch = line.match(/^\s*[-*•]\s*(.+)$/u);
    if (simpleMatch && /标题|悬念|冲突|结果|为什么|怎么|警告|内幕|逆袭|数字/u.test(simpleMatch[1])) {
      addCandidate(simpleMatch[1]);
    }
  }

  return candidates.slice(0, 3);
}

function getAiRecommendedTitleIndex(content) {
  const lower = content.toLowerCase();
  const markers = ['ai推荐', 'ai 推荐', '最佳标题', '推荐标题', '首选标题', '首选'];
  for (const marker of markers) {
    const index = lower.indexOf(marker.toLowerCase());
    if (index === -1) continue;

    const nearby = content.slice(Math.max(0, index - 80), index + 160);
    const match = nearby.match(/([123])[\.,、)]\s*([^\n\r]+)/u) || nearby.match(/标题\s*([123])\s*[:：]?/u);
    if (match) return Number(match[1]);
  }

  return 1;
}

function buildTitlePool(candidates, selectedIndex, aiRecommendedIndex) {
  const titlePool = candidates.map((title, index) => ({
    index: index + 1,
    title,
    role: index + 1 === aiRecommendedIndex ? 'ai_recommended' : 'candidate',
  }));

  const backupCandidates = candidates
    .map((title, index) => ({ index: index + 1, title }))
    .filter((item) => item.index !== selectedIndex);

  return {
    title_pool: titlePool,
    title_backup_pool: backupCandidates.slice(0, 2),
    title_switch_rule: '首发使用主标题；发布 2 小时后点击率 < 5% 切换备用 1；备用 1 再跑 2 小时仍 < 5% 或评论区出现标题疲劳信号时切换备用 2；24h 内最多切换 2 次。',
  };
}

function askWithDefault(rl, promptText, defaultValue, validator) {
  const handleAnswer = (answer) => {
    const normalized = String(answer || '').trim();
    if (normalized.toLowerCase() === 'q' || normalized.toLowerCase() === 'quit') {
      console.log(color('yellow', '🚪 已退出中央管线调度器。'));
      process.exit(0);
    }

    const value = validator(normalized, defaultValue);

    if (value === null) {
      console.log(color('yellow', `⚠️  输入无效；可按回车使用默认值：${defaultValue}`));
      return askWithDefault(rl, promptText, defaultValue, validator);
    }

    return value;
  };

  if (!process.stdin.isTTY) {
    const answer = readNextNonInteractiveLine('');
    return Promise.resolve(handleAnswer(answer));
  }

  return new Promise((resolve) => {
    rl.question(promptText, (answer) => {
      resolve(handleAnswer(answer));
    });
  });
}

async function runPausePoint(stage, rl, options = {}) {
  const state = loadPipelineState();
  const reportPath = requireReport(stage);
  const content = fs.readFileSync(reportPath, 'utf8');
  const pauseName = getPausePointName(stage);

  printHeader('🛑', pauseName);
  printMarkdownReport(pauseName, '读取本地 Agent 报告，等待用户确认。', reportPath);

  if (stage === 'direction') {
    const selectedAngle = options.angle || await askWithDefault(
      rl,
      '1. 请选择写作角度 (A/B/C): ',
      'A',
      normalizeAngle,
    );
    const selectedWordCount = options.wordCount || await askWithDefault(
      rl,
      '2. 请输入目标字数 (如 1500, 2000，按回车默认 1500): ',
      1500,
      normalizeWordCount,
    );
    const selectedTone = options.tone || await askWithDefault(
      rl,
      '3. 请输入写作语气 (如 幽默, 严肃, 大白话，按回车默认 微软雅黑泥土大白话): ',
      '微软雅黑泥土大白话',
      normalizeTone,
    );

    const nextState = updatePipelineState({
      mode: state.mode || options.mode || '手动暂停点模式',
      material_card: state.material_card || null,
      selected_angle: selectedAngle,
      selected_word_count: selectedWordCount,
      selected_tone: selectedTone,
      pause_point_1_completed_at: new Date().toISOString(),
    });

    printJsonPanel('✅ 暂停点 1 已落盘', [
      ['写作角度', nextState.selected_angle],
      ['目标字数', nextState.selected_word_count],
      ['写作语气', nextState.selected_tone],
    ]);

    return nextState;
  }

  if (stage === 'title') {
    const candidates = parseTitleCandidates(content);
    const aiRecommendedIndex = getAiRecommendedTitleIndex(content);
    const safeRecommendedIndex = Math.min(Math.max(aiRecommendedIndex || 1, 1), Math.max(candidates.length, 1));

    console.log('');
    console.log('📦 Agent #2 标题候选池：');
    if (candidates.length === 0) {
      console.log(color('yellow', '⚠️  未从报告中解析到标题候选；请在 agent2_output.md 中使用“1. 标题”格式。'));
    } else {
      candidates.forEach((title, index) => {
        const badge = index + 1 === safeRecommendedIndex ? '  [AI 推荐]' : '';
        console.log(`  ${index + 1}. ${title}${badge}`);
      });
      console.log('');
    }

    const choice = await askWithDefault(
      rl,
      '1. 请选择你最喜欢的主标题 (输入 1, 2 或 3，按回车默认选择 AI 推荐的最佳标题): ',
      String(safeRecommendedIndex),
      (answer) => {
        if (!answer) return safeRecommendedIndex;
        const number = Number(answer);
        if (!Number.isInteger(number) || number < 1 || number > candidates.length) return null;
        return number;
      },
    );

    if (candidates.length === 0) {
      console.error(color('red', '✗ [orchestrator] 标题报告未解析出候选标题，无法写入 selected_title。'));
      process.exit(1);
    }

    const selectedIndex = Number(choice);
    const selectedTitle = candidates[selectedIndex - 1];
    const titlePool = buildTitlePool(candidates, selectedIndex, safeRecommendedIndex);
    const nextState = updatePipelineState({
      mode: state.mode || options.mode || '手动暂停点模式',
      material_card: state.material_card || null,
      selected_title: selectedTitle,
      selected_title_index: selectedIndex,
      ai_recommended_title_index: safeRecommendedIndex,
      ai_recommended_title: candidates[safeRecommendedIndex - 1],
      ...titlePool,
      pause_point_2_completed_at: new Date().toISOString(),
    });

    printJsonPanel('✅ 暂停点 2 已落盘', [
      ['主标题', nextState.selected_title],
      ['主标题编号', nextState.selected_title_index],
      ['备用标题数', nextState.title_backup_pool.length],
    ]);

    return nextState;
  }

  if (stage === 'quality') {
    const scores = parseQualityScores(content);
    printQualityScores(scores);

    const choice = await askWithDefault(
      rl,
      '1. 请选择终稿质检决策 (1: 自动修复 AI 腔并输出纯净 Word, 2: 忽略质检警告强制输出 Word, 3: 打回重写): ',
      '1',
      (answer) => {
        if (!answer) return '1';
        if (!['1', '2', '3'].includes(answer)) return null;
        return answer;
      },
    );

    const actionMap = {
      1: 'auto_fix_ai_style_and_export_clean_word',
      2: 'ignore_quality_warnings_and_force_export_word',
      3: 'send_back_for_rewrite',
    };

    const nextState = updatePipelineState({
      mode: state.mode || options.mode || '手动暂停点模式',
      material_card: state.material_card || null,
      quality_action: actionMap[Number(choice)],
      quality_action_label: choice,
      quality_scores: scores,
      quality_report_path: relativeToRoot(reportPath),
      pause_point_3_completed_at: new Date().toISOString(),
    });

    printJsonPanel('✅ 暂停点 3 已落盘', [
      ['质检决策', nextState.quality_action],
      ['致命层得分', scores.fatal ? scores.fatal.score : '(未解析)'],
      ['核心层得分', scores.core ? scores.core.score : '(未解析)'],
      ['加分层得分', scores.bonus ? scores.bonus.score : '(未解析)'],
    ]);

    return nextState;
  }

  throw new Error(`未知暂停点阶段：${stage}`);
}

async function runPendingPausePoints(rl, state) {
  const pending = [];

  if (fs.existsSync(AGENT1_REPORT_FILE) && !state.selected_angle) {
    pending.push('direction');
  }
  if (fs.existsSync(AGENT2_REPORT_FILE) && !state.selected_title) {
    pending.push('title');
  }
  if (fs.existsSync(QUALITY_REPORT_FILE) && !state.quality_action) {
    pending.push('quality');
  }

  if (pending.length === 0) {
    console.log(color('dim', '📌 未发现未完成暂停点；pipeline_state.json 已保持当前上下文。'));
    return state;
  }

  console.log(color('cyan', `🧭 检测到 ${pending.length} 个未完成暂停点：${pending.map((item) => getPausePointName(item)).join(' → ')}`));

  let nextState = state;
  for (const stage of pending) {
    nextState = await runPausePoint(stage, rl, { mode: nextState.mode });
  }

  return nextState;
}

function resolvePauseStage(args) {
  const pauseFlagIndex = args.findIndex((arg) => arg === '--pause' || arg === '--pause-point' || arg === '--stage');
  if (pauseFlagIndex >= 0) {
    const raw = args[pauseFlagIndex + 1];
    if (!raw) {
      console.error(color('red', `✗ [orchestrator] ${args[pauseFlagIndex]} 缺少阶段参数。`));
      process.exit(1);
    }

    const stage = PAUSE_POINT_ALIASES[String(raw).toLowerCase()];
    if (!stage) {
      console.error(color('red', `✗ [orchestrator] 未知暂停点阶段：${raw}`));
      process.exit(1);
    }
    return stage;
  }

  const inlineFlag = args.find((arg) => arg.startsWith('--pause=') || arg.startsWith('--pause-point=') || arg.startsWith('--stage='));
  if (inlineFlag) {
    const raw = inlineFlag.split('=')[1];
    const stage = PAUSE_POINT_ALIASES[String(raw).toLowerCase()];
    if (!stage) {
      console.error(color('red', `✗ [orchestrator] 未知暂停点阶段：${raw}`));
      process.exit(1);
    }
    return stage;
  }

  return null;
}

async function searchTavily(query, options = {}) {
  const apiKey = loadTavilyApiKey();

  if (!apiKey) {
    throw new Error('未找到 TAVILY_API_KEY，请在项目根目录 .env 中配置');
  }

  const body = {
    api_key: apiKey,
    query,
    search_depth: options.searchDepth || 'advanced',
    include_answer: options.includeAnswer ?? false,
    max_results: options.maxResults || 5,
    days: options.days || 1,
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const res = await fetch(TAVILY_SEARCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Tavily API 错误 ${res.status}：${errText}`);
    }

    return res.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyTavilyTraffic(topic, index) {
  const forwardQuery = `${topic} 抖音 热搜`;
  const reverseQuery = `抖音 热搜 ${topic}`;
  console.log(color('cyan', `🛰️  [Tavily 双向核验] Top ${index}: ${topic}`));

  try {
    const [forward, reverse] = await Promise.all([
      searchTavily(forwardQuery, { days: 1, maxResults: 5 }),
      searchTavily(reverseQuery, { days: 1, maxResults: 5 }),
    ]);

    const fResults = Array.isArray(forward.results) ? forward.results : [];
    const rResults = Array.isArray(reverse.results) ? reverse.results : [];
    const fAnswer = String(forward.answer || '').trim();
    const rAnswer = String(reverse.answer || '').trim();

    const fPassed = fResults.length > 0 || fAnswer.length > 0;
    const rPassed = rResults.length > 0 || rAnswer.length > 0;
    const verified = fPassed && rPassed;

    console.log(color(verified ? 'green' : 'yellow',
      `   ${verified ? '✅' : '⚠️'} 正向 ${fResults.length} 条 / AI 摘要 ${fAnswer ? '有' : '无'}；反向 ${rResults.length} 条 / AI 摘要 ${rAnswer ? '有' : '无'}`));

    return {
      topic,
      tavily_verified: verified,
      tavily_bidirectional: true,
      forward: {
        query: forwardQuery,
        passed: fPassed,
        resultCount: fResults.length,
        answer: fAnswer || null,
      },
      reverse: {
        query: reverseQuery,
        passed: rPassed,
        resultCount: rResults.length,
        answer: rAnswer || null,
      },
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn(color('yellow', `   ⚠️  Tavily 双向核验异常：${err.message}`));
    return {
      topic,
      tavily_verified: false,
      tavily_bidirectional: true,
      error: err.message,
      checkedAt: new Date().toISOString(),
    };
  }
}

async function verifyHotTopicsWithTavily(items) {
  console.log('');
  console.log('──────────────────────────────────────────────');
  console.log('▶️  第三重实机核验：Tavily 全网 24h 搜索');
  console.log('──────────────────────────────────────────────');

  const verified = [];
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const title = String(item.title || item.word || item.name || '').trim();
    if (!title) {
      verified.push({ ...item, tavily_verified: false, tavily_reason: 'topic title is empty' });
      continue;
    }

    const result = await verifyTavilyTraffic(title, index + 1);
    verified.push({ ...item, ...result });
  }

  return verified;
}

async function runLongTextMode(reason = 'manual', existingRl = null, textOverride = null) {
  fs.mkdirSync(ANALYSES_DIR, { recursive: true });

  const promptText = "⌨️ [PROMPT] 请输入或直接粘贴你想用于写作的原始参考素材/草稿文本（输入完成后，可在新一行输入 'EOF' 或按 Ctrl+D 结束录入）：";
  let text = textOverride === null ? null : String(textOverride).replace(/\r?\n$/u, '');

  if (text !== null) {
    if (!text.trim()) {
      console.error(color('red', '✗ [orchestrator] 长文录入为空，请至少提供一段写作参考素材。'));
      process.exit(1);
    }

    fs.writeFileSync(SCRAPED_SOURCE_FILE, text, 'utf8');
    console.log(color('green', `✅ 已写入底层写作素材卡：analyses/scraped_source.txt（${Buffer.byteLength(text, 'utf8')} 字节）`));

    return {
      mode: '长文录入模式',
      cardType: 'scraped_source.txt',
      path: SCRAPED_SOURCE_FILE,
      size: Buffer.byteLength(text, 'utf8'),
      source: reason === 'fallback' ? 'URL 抓取全败降级' : '用户直接录入',
    };
  }

  const lines = [];
  let settled = false;
  const rl = existingRl || createReadlineInterface();

  printHeader('🧾 长文录入模式', reason === 'fallback' ? 'URL 抓取全败，已自动降级到长文录入。' : '由交互菜单启动长文录入。');
  console.log(promptText);

  await new Promise((resolve, reject) => {
    const finish = (capturedText) => {
      if (settled) return;
      settled = true;
      rl.removeAllListeners('line');
      rl.removeAllListeners('close');
      if (!existingRl) rl.close();
      resolve(capturedText);
    };

    rl.on('line', (line) => {
      if (line.trim() === 'EOF') {
        finish(lines.join('\n'));
        return;
      }
      lines.push(line);
    });

    rl.on('close', () => {
      finish(lines.join('\n'));
    });

    rl.on('SIGINT', () => {
      if (!settled) {
        settled = true;
        console.log('\n');
        process.exit(130);
      }
    });

    process.stdin.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    if (!process.stdin.isTTY) {
      rl.prompt(true);
    }
  });

  const capturedInput = lines.join('\n').replace(/\n+$/u, '');
  if (!capturedInput.trim()) {
    console.error(color('red', '✗ [orchestrator] 长文录入为空，请至少提供一段写作参考素材。'));
    process.exit(1);
  }

  fs.writeFileSync(SCRAPED_SOURCE_FILE, capturedInput, 'utf8');

  console.log(color('green', `✅ 已写入底层写作素材卡：analyses/scraped_source.txt（${Buffer.byteLength(capturedInput, 'utf8')} 字节）`));

  return {
    mode: '长文录入模式',
    cardType: 'scraped_source.txt',
    path: SCRAPED_SOURCE_FILE,
    size: Buffer.byteLength(capturedInput, 'utf8'),
    source: reason === 'fallback' ? 'URL 抓取全败降级' : '用户直接录入',
  };
}

async function runUrlMode(url) {
  printHeader('🌐 URL 模式', `目标 URL：${url}`);

  const crawler = runScript('crawler_pipeline.js', [url]);

  if (crawler.status === 0) {
    if (!fs.existsSync(SCRAPED_SOURCE_FILE)) {
      console.error(color('red', '✗ [orchestrator] crawler_pipeline.js 退出成功，但未生成 analyses/scraped_source.txt。'));
      process.exit(1);
    }

    const size = fs.statSync(SCRAPED_SOURCE_FILE).size;
    console.log(color('green', `✅ URL 抓取成功：已生成底层写作素材卡 analyses/scraped_source.txt（${size} 字节）`));

    return {
      mode: 'URL 模式',
      cardType: 'scraped_source.txt',
      path: SCRAPED_SOURCE_FILE,
      size,
      source: url,
    };
  }

  if (crawler.status === 2) {
    console.log(color('yellow', '⚠️  [Warning] crawler_pipeline.js 返回退出码 2：所有抓取通道均失败。'));
    console.log(color('yellow', '⚠️  由于网络因素，中央管线自动退回并切换至【长文录入模式】。'));
    return runLongTextMode('fallback');
  }

  console.error(color('red', `✗ [orchestrator] crawler_pipeline.js 执行失败，退出码：${crawler.status}`));
  process.exit(crawler.status ?? 1);
}

function readDouyinHots() {
  if (!fs.existsSync(DOUYIN_HOTS_FILE)) {
    throw new Error(`热榜文件不存在：${DOUYIN_HOTS_FILE}`);
  }

  const parsed = JSON.parse(fs.readFileSync(DOUYIN_HOTS_FILE, 'utf8'));
  const items = Array.isArray(parsed.data) ? parsed.data : [];

  if (items.length < 1) {
    throw new Error(`douyin_hots.json 中无有效话题（当前 ${items.length} 条）`);
  }

  if (parsed.traffic_verified !== true) {
    console.log(color('yellow', `⚠️  [Traffic Gate] douyin_hots.json 缺少 traffic_verified=true，请重新运行 extract_douyin_hots.js。`));
  }

  return items.slice(0, 10);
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

function formatHotNumber(value) {
  const num = normalizeHot(value);
  if (num <= 0) return String(value || '');
  return num.toLocaleString('zh-CN');
}

function analyzeAudienceBurst(topic) {
  const t = String(topic || '');
  if (/高考|查分|分数|志愿|录取|中考/.test(t)) return '考生家长刚需共情，分数焦虑 + 名场面回忆杀';
  if (/房价|房贷|降息|楼市|房产|月供/.test(t)) return '有房族资产焦虑，月供压力 + 政策敏感';
  if (/AI|大模型|人工智能|机器人|科技|芯片|算法/.test(t)) return '科技吃瓜群众猎奇，失业焦虑 + 未来想象';
  if (/工资|薪资|加班|裁员|就业|退休|养老/.test(t)) return '打工人情绪共鸣，收入焦虑 + 职场公平';
  if (/健康|癌症|猝死|养生|医保|看病/.test(t)) return '健康焦虑泛人群，养生恐慌 + 共情转发';
  if (/孩子|教育|补课|学区|家长|校园/.test(t)) return '家长教育焦虑，内卷共鸣 + 政策敏感';
  if (/美食|旅游|景点|穿搭|宠物|生活/.test(t)) return '泛生活用户种草，猎奇 + 实用收藏';
  if (/国际|美国|俄罗斯|战争|外交|制裁|总统/.test(t)) return '国际吃瓜群众，大国博弈 + 民族情绪';
  return '泛头条用户情绪共鸣，冲突钩子 + 身份认同';
}

function formatHotItem(item, index) {
  const title = String(item.title || item.word || item.name || '(未知话题)').trim();
  const hotText = `｜热度：${formatHotNumber(item.hot ?? item.hotValue ?? item.hot_value)}`;
  const badge = item.tavily_verified ? ' [✅ 流量已通过 Tavily 真实性核验]' : (item.tavily_verified === false ? ' [⚠️ Tavily 未通过或未执行]' : '');
  const burst = analyzeAudienceBurst(title);
  return `  ${String(index).padStart(2)}. ${title}${hotText}${badge}\n      🎯 【头条受众/爆点分析】${burst}`;
}

async function chooseHotTopic(rl, items, preselectedChoice = null) {
  const validChoices = items.map((_, index) => String(index + 1));
  const choiceLines = [
    `🔥 抖音 Top ${items.length} 热点选题 ${items.length} 选 1：`,
    ...items.map((item, index) => formatHotItem(item, index + 1)),
  ];

  const promptText = `请输入选题编号（1–${items.length}，输入 Q 退出）：`;
  const answer = preselectedChoice || await askChoice(rl, promptText, choiceLines, validChoices);
  if (preselectedChoice) {
    console.log('');
    for (const line of choiceLines) console.log(line);
  }

  const selected = items[Number(answer) - 1];
  const topic = String(selected.title || selected.word || selected.name || '').trim();

  if (!topic) {
    console.error(color('red', '✗ [orchestrator] 选中的热点话题为空，请检查 analyses/douyin_hots.json。'));
    process.exit(1);
  }

  console.log(color('cyan', `🎯 已选定热点话题：「${topic}」`));
  return topic;
}

async function runHotMode(rl = null, preselectedChoice = null) {
  printHeader('🔥 热点模式 (Douyin Hot List)', '提取 Top 10 → 新鲜度/热度阀门 → Tavily 第三重实机核验 → 10 选 1 → 防幻觉信源透明打印 → 深度研究');

  const extractor = runScript('extract_douyin_hots.js');
  if (extractor.status !== 0) {
    console.error(color('red', `✗ [orchestrator] extract_douyin_hots.js 执行失败，退出码：${extractor.status}`));
    process.exit(extractor.status ?? 1);
  }

  const rawItems = readDouyinHots();
  const items = await verifyHotTopicsWithTavily(rawItems);
  const topic = await chooseHotTopic(rl, items, preselectedChoice);
  const researcher = runScript('hotspot_researcher.js', [topic]);

  if (researcher.status !== 0) {
    console.error(color('red', `✗ [orchestrator] hotspot_researcher.js 执行失败，退出码：${researcher.status}`));
    process.exit(researcher.status ?? 1);
  }

  if (!fs.existsSync(HOTSPOT_CARD_FILE)) {
    console.error(color('red', '✗ [orchestrator] hotspot_researcher.js 退出成功，但未生成 analyses/hotspot_research_card.md。'));
    process.exit(1);
  }

  const size = fs.statSync(HOTSPOT_CARD_FILE).size;
  console.log(color('green', `✅ 热点研究完成：已生成爆款素材卡 analyses/hotspot_research_card.md（${size} 字节）`));

  return {
    mode: '热点模式 (Douyin Hot List)',
    cardType: 'hotspot_research_card.md',
    path: HOTSPOT_CARD_FILE,
    size,
    source: topic,
  };
}

async function chooseModeFromMenu(reason, stdinBuffer = '') {
  const promptText = '请选择中央管线启动模式（1 / 2 / 3，输入 Q 退出）：';
  const choices = [
    '🚀 中央管线调度器 — 第一阶段入口',
    '  1. 【URL 模式】抓取指定网页并装配 scraped_source.txt',
    '  2. 【热点模式 (Douyin Hot List)】Top 10 热榜 → 10 选 1 → 防幻觉信源透明打印 → Tavily 深度研究',
    '  3. 【长文录入模式】直接粘贴原始参考素材 / 草稿文本',
  ];

  if (!process.stdin.isTTY && !stdinBuffer.trim()) {
    console.error(color('red', '✗ [orchestrator] 非交互环境缺少 stdin 输入，无法进入菜单或长文录入。'));
    process.exit(1);
  }

  if (stdinBuffer && stdinBuffer.trim()) {
    const lines = stdinBuffer.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
    const answer = lines.shift();

    if (answer === '1') {
      const url = lines.shift();
      if (!isHttpUrl(url)) {
        console.error(color('red', '✗ [orchestrator] 管道 stdin 中 URL 模式缺少有效 http(s) URL。'));
        process.exit(1);
      }
      return runUrlMode(url);
    }

    if (answer === '2') {
      const hotChoice = lines.shift();
      const choiceNum = Number(hotChoice);
      if (!Number.isInteger(choiceNum) || choiceNum < 1 || choiceNum > 10) {
        console.error(color('red', '✗ [orchestrator] 管道 stdin 中热点 10 选 1 缺少有效编号（1–10）。'));
        process.exit(1);
      }
      return runHotMode(null, hotChoice);
    }

    if (answer === '3') {
      if (lines.length > 0 && lines[lines.length - 1] === 'EOF') {
        lines.pop();
      }
      return runLongTextMode('manual', null, lines.join('\n'));
    }

    console.error(color('red', '✗ [orchestrator] 管道 stdin 中未找到有效模式编号（1 / 2 / 3）。'));
    process.exit(1);
  }

  const rl = createReadlineInterface();

  try {
    const answer = await askChoice(rl, promptText, choices);
    if (answer === '1') {
      const url = await askText(rl, '请输入待抓取 URL：');
      if (!isHttpUrl(url)) {
        console.error(color('red', `✗ [orchestrator] URL 不合法：${url}`));
        process.exit(1);
      }
      return runUrlMode(url);
    }

    if (answer === '2') {
      return runHotMode(rl);
    }

    return runLongTextMode('manual', rl);
  } finally {
    rl.close();
  }
}

function printMaterialReport(material) {
  const relativePath = path.relative(ROOT_DIR, material.path);
  const previewPath = material.path;
  updatePipelineState({
    mode: material.mode,
    material_card: relativePath,
    material_card_type: material.cardType,
    material_card_source: material.source,
  });
  let preview = '';

  try {
    const content = fs.readFileSync(previewPath, 'utf8');
    const firstLines = content.split(/\r?\n/u).filter(Boolean).slice(0, 5).join('\n');
    preview = firstLines || '(素材卡为空)';
  } catch {
    preview = '(无法读取素材卡预览)';
  }

  console.log('');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║   🧩 第一阶段素材卡装配报告                              ║');
  console.log('╠════════════════════════════════════════════════════════════╣');
  console.log(`║   启动模式：${material.mode.padEnd(28)} ║`);
  console.log(`║   素材类型：${material.cardType.padEnd(28)} ║`);
  console.log(`║   素材来源：${String(material.source).slice(0, 28).padEnd(28)} ║`);
  console.log(`║   文件路径：${relativePath.padEnd(28)} ║`);
  console.log(`║   文件大小：${String(material.size).padEnd(28)} bytes ║`);
  console.log('╠════════════════════════════════════════════════════════════╣');
  console.log('║   预览：');
  preview.split(/\r?\n/u).slice(0, 5).forEach((line) => {
    console.log(`║   ${line.slice(0, 52).padEnd(52)} ║`);
  });
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('');
  console.log(color('cyan', '🛰️  [DEBUG] Material card assembled. Agent #1 topic consensus stage ready.'));
  console.log(color('green', '🎉 [SUCCESS] 第一阶段：素材获取与热点研究已全部闭环！已成功装配爆款数据素材卡，准备无缝衔接至 Agent #1 选题共识阶段。'));
}

async function main() {
  const args = process.argv.slice(2);
  const state = loadPipelineState();
  const hasStateFile = fs.existsSync(PIPELINE_STATE_FILE);

  if (args.includes('-h') || args.includes('--help')) {
    printUsage();
    return;
  }

  if (hasStateFile) {
    printRestoredState(state);
  }

  const pauseStage = resolvePauseStage(args);
  if (pauseStage) {
    const rl = createReadlineInterface();
    try {
      await runPausePoint(pauseStage, rl, { mode: state.mode });
    } finally {
      rl.close();
    }
    return;
  }

  if (args.includes('--resume')) {
    const rl = createReadlineInterface();
    try {
      await runPendingPausePoints(rl, state);
    } finally {
      rl.close();
    }
    return;
  }

  let material;

  if (args.length === 1 && isHttpUrl(args[0])) {
    material = await runUrlMode(args[0]);
  } else if (args.length === 1 && (args[0] === '--hot' || args[0] === '--douyin')) {
    material = await runHotMode();
  } else if (args.length === 1 && args[0] === '--long') {
    material = await runLongTextMode('manual');
  } else if (args.length === 0) {
    const stdinBuffer = process.stdin.isTTY ? '' : fs.readFileSync(0, 'utf8');
    if (!process.stdin.isTTY && !stdinBuffer.trim()) {
      const rl = createReadlineInterface();
      try {
        await runPendingPausePoints(rl, state);
      } finally {
        rl.close();
      }
      return;
    }
    material = await chooseModeFromMenu('none', stdinBuffer);
  } else {
    console.error(color('red', '✗ [orchestrator] 参数不合法。'));
    printUsage();
    process.exit(1);
  }

  printMaterialReport(material);

  if (process.stdin.isTTY) {
    const nextState = loadPipelineState();
    const rl = createReadlineInterface();
    try {
      await runPendingPausePoints(rl, nextState);
    } finally {
      rl.close();
    }
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(color('red', `✗ [orchestrator] 未捕获异常：${err.message}`));
    process.exit(1);
  });
}

module.exports = {
  isHttpUrl,
  runUrlMode,
  runHotMode,
  runLongTextMode,
  chooseModeFromMenu,
  printMaterialReport,
  parseEnvFile,
  loadEnv,
  searchTavily,
  verifyHotTopicsWithTavily,
  readDouyinHots,
  loadPipelineState,
  savePipelineState,
  runPausePoint,
  runPendingPausePoints,
  parseQualityScores,
  parseTitleCandidates,
};
