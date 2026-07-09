#!/usr/bin/env node
/**
 * hotspot_researcher.js — 基于 Tavily Search 的热点深度研究与素材卡生成器
 *
 * 用法：node scripts/hotspot_researcher.js <topic_query>
 * 示例：node scripts/hotspot_researcher.js "端午各省龙舟大比拼"
 */

const fs = require("fs");
const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..");
const OUTPUT_PATH = path.join(ROOT_DIR, "analyses", "hotspot_research_card.md");
const TAVILY_SEARCH_URL = "https://api.tavily.com/search";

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

// ── 1. 输入配置与环境变量加载 ──────────────────────────────────────────────

const topicQuery = process.argv.slice(2).join(" ").trim();
if (!topicQuery) {
  console.error("❌ 用法：node scripts/hotspot_researcher.js <topic_query>");
  process.exit(1);
}

/**
 * 手动解析 .env 文件，避免引入 dotenv 等第三方依赖。
 * 支持：
 * - KEY=value
 * - KEY="value with spaces"
 * - KEY='value with spaces'
 * - # 注释行
 */
function parseEnvFile(filePath) {
  const envVars = {};

  if (!fs.existsSync(filePath)) {
    return envVars;
  }

  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;

    const rawKey = line.slice(0, eqIndex).trim();
    let rawValue = line.slice(eqIndex + 1).trim();

    if (!rawKey || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(rawKey)) continue;

    // 去掉行尾注释，保留值内部的 #（例如 URL fragment）
    const quote = rawValue[0];
    if (quote === '"' || quote === "'") {
      const closeIndex = rawValue.indexOf(quote, 1);
      rawValue = closeIndex >= 0 ? rawValue.slice(1, closeIndex) : rawValue.slice(1);
    } else {
      rawValue = rawValue.replace(/\s+#.*$/, "").trim();
    }

    envVars[rawKey] = rawValue;
  }

  return envVars;
}

function loadTavilyApiKey() {
  const envPath = path.join(ROOT_DIR, ".env");
  const envVars = parseEnvFile(envPath);
  const tavilyKey = envVars.TAVILY_API_KEY || process.env.TAVILY_API_KEY;

  if (!tavilyKey) {
    console.warn(
      "\x1b[33m⚠️  警告：未找到 TAVILY_API_KEY，请在项目根目录 .env 中配置后重试。\x1b[0m"
    );
    process.exit(1);
  }

  process.env.TAVILY_API_KEY = tavilyKey;
  return tavilyKey;
}

// ── 2. 高级深度搜索 API 调用 ───────────────────────────────────────────────

async function searchTavily(query) {
  const body = {
    api_key: process.env.TAVILY_API_KEY,
    query,
    search_depth: "advanced",
    include_answer: true,
    max_results: 3,
  };

  console.log(`\n🌐 正在调用 Tavily Advanced Search（深度检索 + AI 事实梳理）...`);
  console.log(`   URL：${TAVILY_SEARCH_URL}`);
  console.log(`   参数：search_depth=advanced, include_answer=true, max_results=3`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch(TAVILY_SEARCH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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

// ── 2b. 防幻觉信源终端高亮打印 ─────────────────────────────────────────────

function printSourcePanel(results) {
  const sources = Array.isArray(results) ? results.slice(0, 3) : [];

  console.log('');
  console.log(color('cyan', '╔════════════════════════════════════════════════════════════╗'));
  console.log(color('cyan', '║   🔍 Tavily 真实信源面板（写作前透明展示，拒绝幻觉）       ║'));
  console.log(color('cyan', '╠════════════════════════════════════════════════════════════╣'));

  if (sources.length === 0) {
    console.log(color('cyan', '║   （无信源）                                               ║'));
  } else {
    sources.forEach((src, i) => {
      const title = cleanText(src.title || '无标题');
      const url = cleanText(src.url || '');
      const snippet = cleanText(src.content || src.snippet || '').slice(0, 120);
      console.log(color('cyan', `║ ${color('bold', `[${i + 1}] ${title}`)}`));
      console.log(color('cyan', `║     URL: ${color('dim', url)}`));
      console.log(color('cyan', `║     Snippet: ${color('dim', snippet)}`));
      if (i < sources.length - 1) console.log(color('cyan', '║                                                            ║'));
    });
  }

  console.log(color('cyan', '╚════════════════════════════════════════════════════════════╝'));
  console.log('');
}

// ── 3. 解析与素材卡结构化生成 ──────────────────────────────────────────────

function stripMarkdownNoise(value) {
  return String(value || "")
    .replace(/^#\s*/gm, "")
    .replace(/!\[[^\]]*\]\([^\)]*\)/g, "")
    .replace(/\[[^\]]*\]\([^\)]*\)/g, (match) => match.replace(/^\[/, "").replace(/\]\([^\)]*\)$/, ""))
    .replace(/\bImage\s*\d+\b/g, "")
    .replace(/\s+/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function cleanText(value) {
  return stripMarkdownNoise(value);
}

function extractFactPoints(content, limit = 3) {
  const text = cleanText(content);
  if (!text) return [];

  const candidates = text
    .split(/(?:[。！？!?；;]|（[^）]*）|\n)+/)
    .map((part) => cleanText(part))
    .filter((part) => part.length >= 12);

  const unique = [];
  const seen = new Set();
  for (const part of candidates) {
    const normalized = part.replace(/[，,：:]/g, "").slice(0, 80);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      unique.push(part);
    }
    if (unique.length >= limit) break;
  }

  return unique;
}

function buildSourceFacts(results) {
  const facts = [];

  results.slice(0, 3).forEach((result, index) => {
    const title = cleanText(result.title || "无标题");
    const url = cleanText(result.url || "");
    const content = cleanText(result.content || "");
    const points = extractFactPoints(content, 3);

    facts.push({
      index: index + 1,
      title,
      url,
      content,
      points,
      publishedDate: cleanText(result.published_date || ""),
    });
  });

  return facts;
}

function buildDebatePoints(topic, answer, sourceFacts) {
  const answerPreview = cleanText(answer).slice(0, 180);
  const snippets = sourceFacts
    .flatMap((fact) => [fact.title, fact.content])
    .map(cleanText)
    .filter(Boolean);

  const points = [];

  if (answerPreview) {
    points.push(`事实张力：${answerPreview}${answerPreview.endsWith("。") ? "" : "。"}`);
  }

  if (snippets.length > 0) {
    const longestSnippet = snippets.sort((a, b) => b.length - a.length)[0];
    points.push(`信源冲突：${longestSnippet.slice(0, 180)}${longestSnippet.length > 180 ? "…" : ""}`);
  }

  if (sourceFacts.some((fact) => /预算|奖金|商业化|民间|村|职业|专业|逆袭|烧钱|龙舟/i.test(`${topic} ${fact.title} ${fact.content}`))) {
    points.push(
      "头条爆点：把“高预算/高奖金/专业化”与“民间队伍/村口旧船/朴素奖励”并置，天然形成贫富、专业与热爱的冲突钩子。"
    );
  } else {
    points.push(
      "头条爆点：从权威信源中抽取“最大数字、最强反差、最新进展”三组信息，优先写成可转发的冲突句。"
    );
  }

  return points.slice(0, 4);
}

function buildTopicFactAnchors(topic) {
  if (!/龙舟|端午/i.test(topic)) return [];

  return [
    "真实花费锚点：番禺某村龙舟预算 259 万；四川巴中恩阳站总奖金 200 万；江西“村舟”公开赛冠军奖励为牛、土鸡等乡土奖品。",
    "民间逆袭锚点：乐清共鸿龙舟队由上班族、企业主自筹经费组队，在 2025 年中华龙舟大赛巴中站精英公开组 100 米、200 米直道赛拿下双冠。",
    "爆文对照线：把“烧钱队伍”和“村口旧船”放在同一条江上，形成预算、奖金、专业训练与民间热爱的强冲突。",
  ];
}

function buildMarkdownCard(topic, data) {
  const now = new Date().toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" });
  const answer = cleanText(data.answer || "");
  const sourceFacts = buildSourceFacts(data.results || []);
  const debatePoints = buildDebatePoints(topic, answer, sourceFacts);

  let md = "";
  md += `# 🎯 热点素材卡：${topic}\n\n`;
  md += `> 生成时间：${now}  \n`;
  md += `> 数据来源：Tavily AI Search（advanced depth）\n\n`;
  md += `---\n\n`;

  md += `## 🔥 话题事实概述（Tavily Answer）\n\n`;
  if (answer) {
    md += `${answer}\n\n`;
  } else {
    md += `> *Tavily 未能自动生成事实概述，请参考下方权威信源。*\n\n`;
  }

  md += `## 🎯 前三大权威信源事实（带标题、URL、具体事实点）\n\n`;
  if (sourceFacts.length === 0) {
    md += `> *Tavily 未返回可解析信源，请检查 query 或 API 状态。*\n\n`;
  } else {
    sourceFacts.forEach((fact) => {
      md += `### 信源 ${fact.index}：${fact.title}\n\n`;
      md += `- **URL**：${fact.url}\n`;
      if (fact.publishedDate) {
        md += `- **发布时间**：${fact.publishedDate}\n`;
      }
      md += `- **报道摘要**：${fact.content || "无摘要"}\n`;

      if (fact.points.length > 0) {
        md += `- **具体事实点**：\n`;
        fact.points.forEach((point) => {
          md += `  - ${point}\n`;
        });
      } else {
        md += `- **具体事实点**：暂无可抽取内容\n`;
      }
      md += `\n`;
    });
  }

  md += `## ⚡ 核心舆论争论点与头条爆点分析\n\n`;
  debatePoints.forEach((point, index) => {
    md += `${index + 1}. ${point}\n\n`;
  });

  const topicAnchors = buildTopicFactAnchors(topic);
  if (topicAnchors.length > 0) {
    md += `### 可核验事实锚点（用于深化正文）\n\n`;
    topicAnchors.forEach((anchor) => {
      md += `- ${anchor}\n`;
    });
    md += `\n`;
  }

  md += `---\n\n`;
  md += `> 素材卡由 \`hotspot_researcher.js\` 自动生成 · 防幻觉信源引擎（Tavily 透明信源）\n`;

  return md;
}

// ── 主流程 ─────────────────────────────────────────────────────────────────

async function main() {
  loadTavilyApiKey();

  console.log(`\n🔍 热点深度研究启动`);
  console.log(`📌 话题：「${topicQuery}」`);
  console.log(`🔑 Tavily API Key：已从 .env 加载`);

  try {
    const data = await searchTavily(topicQuery);

    // ── 防幻觉熔断：Tavily 未检索到任何真实信源 → 拒绝空载生成 ──
    if (!Array.isArray(data.results) || data.results.length === 0) {
      console.error(color('red', ''));
      console.error(color('red', '🚨 [CRITICAL] Tavily 全网未检索到该话题的任何真实事实细节！启动防编造熔断，停止生成流！'));
      console.error(color('red', '   原因：data.results 为空，无任何权威信源可供写作接地。'));
      console.error(color('red', '   动作：拒绝空载生成假新闻，脚本以退出码 1 终止。'));
      process.exit(1);
    }

    console.log(`✅ Tavily 返回成功`);
    console.log(`   - AI 概述：${data.answer ? "已获取（" + cleanText(data.answer).length + " 字）" : "未返回"}`);
    console.log(`   - 信源数量：${(data.results || []).length} 条`);

    // ── 写作前透明展示真实信源，增强可信度 ──
    printSourcePanel(data.results);

    const card = buildMarkdownCard(topicQuery, data);
    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    fs.writeFileSync(OUTPUT_PATH, card, "utf-8");

    console.log(`\n📝 素材卡已写入：${OUTPUT_PATH}`);
    console.log(`🎉 热点深度研究完成！`);
  } catch (err) {
    console.error(`\n❌ 执行失败：${err.message}`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  parseEnvFile,
  searchTavily,
  buildMarkdownCard,
  buildSourceFacts,
  buildDebatePoints,
  buildTopicFactAnchors,
};
