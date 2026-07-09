#!/usr/bin/env node
/**
 * scripts / firecrawl_scraper.js
 *
 * 深度定制的 Firecrawl 数据抓取接口
 *
 * 用法：
 *   node scripts/firecrawl_scraper.js <url>
 *
 * 示例：
 *   node scripts/firecrawl_scraper.js https://www.toutiao.com/article/...
 *
 * 环境变量：
 *   FIRECRAWL_API_KEY — Firecrawl API Key（优先读取系统环境变量，
 *                     其次尝试加载根目录或 scripts/ 目录下的 .env 文件）
 *
 * 工作流：
 *   1. 获取 URL 参数 & API Key
 *   2. 向 Firecrawl scrape API 发起 POST 请求（markdown / onlyMainContent / waitFor）
 *   3. 成功 → 正文写入 analyses/scraped_source.txt，process.exit(0)
 *   4. 失败 → 清晰报错，process.exit(1)（供外部调度器触发降级链路）
 */

'use strict';

const fs   = require('fs');
const path = require('path');

// ──────────────────────────────────────────────
// 0. CLI 参数校验
// ──────────────────────────────────────────────
const url = process.argv[2];

if (!url) {
  console.error('✗ [firecrawl_scraper] 缺少必要参数：<url>');
  console.error('  用法：node scripts/firecrawl_scraper.js <url>');
  process.exit(1);
}

// 简单校验 URL 格式
try {
  new URL(url);
} catch {
  console.error(`✗ [firecrawl_scraper] 无效 URL：${url}`);
  process.exit(1);
}

// ──────────────────────────────────────────────
// 1. 路径常量
// ──────────────────────────────────────────────
const projectRoot = path.resolve(__dirname, '..');
const outputFile  = path.join(projectRoot, 'analyses', 'scraped_source.txt');

// ──────────────────────────────────────────────
// 2. 环境变量加载（系统优先，降级读取 .env 文件）
// ──────────────────────────────────────────────
/**
 * 尝试从指定路径的 .env 文件解析 KEY=VALUE 格式的环境变量
 * 仅填充尚未在 process.env 中存在的变量
 */
function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;

  try {
    const content  = fs.readFileSync(envPath, 'utf8');
    const lines   = content.split(/\r?\n/);

    for (const line of lines) {
      const trimmed = line.trim();
      // 跳过空行与注释
      if (!trimmed || trimmed.startsWith('#')) continue;

      const eqIndex = trimmed.indexOf('=');
      if (eqIndex === -1) continue;

      const key   = trimmed.slice(0, eqIndex).trim();
      let   value = trimmed.slice(eqIndex + 1).trim();

      // 去除首尾引号（单层引号）
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }

      // 仅当系统环境变量中未设置时才写入
      if (key && !process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch (err) {
    console.error(`⚠️ [firecrawl_scraper] 读取 .env 文件失败：${envPath}`);
    console.error(`  ${err.message}`);
  }
}

// FIRECRAWL_API_KEY 来源优先级：
//   1. 系统环境变量（process.env 中已有的）
//   2. .env 文件（根目录 → scripts/ 目录）
//   3. 未配置 → 降级提示并退出
if (!process.env.FIRECRAWL_API_KEY) {
  // 尝试根目录 .env
  loadEnvFile(path.join(projectRoot, '.env'));
}

if (!process.env.FIRECRAWL_API_KEY) {
  // 尝试 scripts/ 目录 .env
  loadEnvFile(path.join(projectRoot, 'scripts', '.env'));
}

if (!process.env.FIRECRAWL_API_KEY) {
  console.error('⚠️ [Warning] 未配置 FIRECRAWL_API_KEY，Firecrawl 链路降级...');
  console.error('  请设置环境变量 FIRECRAWL_API_KEY，或在根目录/.env / scripts/.env 中配置。');
  process.exit(1);
}

// ──────────────────────────────────────────────
// 3. 主抓取流程
// ──────────────────────────────────────────────
async function scrape() {
  console.log(`\n[firecrawl_scraper] 目标 URL：${url}`);
  console.log('[firecrawl_scraper] 正在调用 Firecrawl scrape API …\n');

  try {
    const controller = new AbortController();
    const timeoutId  = setTimeout(() => controller.abort(), 60_000); // 60 秒超时

    const response = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.FIRECRAWL_API_KEY}`,
      },
      body: JSON.stringify({
        url,
        formats: ['markdown'],
        onlyMainContent: true,
        waitFor: 2000,
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // ── 非 200 响应处理 ──
    if (!response.ok) {
      const errText = await response.text().catch(() => '(无法读取响应体)');
      console.error(`✗ [firecrawl_scraper] Firecrawl API 返回错误：HTTP ${response.status}`);
      console.error(`  响应内容：${errText.slice(0, 300)}`);
      process.exit(1);
    }

    // ── 解析响应体 ──
    let data;
    try {
      data = await response.json();
    } catch {
      console.error('✗ [firecrawl_scraper] Firecrawl API 响应体 JSON 解析失败');
      process.exit(1);
    }

    // ── 提取 markdown 正文 ──
    const markdown = data?.data?.markdown;

    if (!markdown || typeof markdown !== 'string' || markdown.trim().length === 0) {
      console.error('✗ [firecrawl_scraper] Firecrawl 返回数据中未找到正文（data.markdown 为空）');
      console.error(`  完整响应结构：${JSON.stringify(data, null, 2).slice(0, 500)}`);
      process.exit(1);
    }

    // ── 确保输出目录存在 ──
    const outputDir = path.dirname(outputFile);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // ── 写入缓存文件 ──
    fs.writeFileSync(outputFile, markdown.trim(), 'utf8');

    console.log('\n══════════════════════════════════════');
    console.log('✓ [firecrawl_scraper] 抓取成功！');
    console.log(`  正文长度：${markdown.trim().length} 字符`);
    console.log(`  缓存路径：analyses/scraped_source.txt`);
    console.log('══════════════════════════════════════\n');

    process.exit(0);

  } catch (err) {
    if (err.name === 'AbortError') {
      console.error('✗ [firecrawl_scraper] Firecrawl 请求超时（60s），请检查网络或稍后重试。');
    } else if (err.code === 'ENOTFOUND' || err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET') {
      console.error(`✗ [firecrawl_scraper] 网络错误（${err.code}）：无法连接 Firecrawl API，请检查网络。`);
    } else if (err.type === 'system') {
      console.error(`✗ [firecrawl_scraper] 系统错误：${err.message}`);
    } else {
      console.error(`✗ [firecrawl_scraper] 抓取过程中发生异常：${err.message}`);
    }

    // 打印详细警告，确保外部调度器能感知并触发下一级降级链路
    console.error('  → Firecrawl 链路不可用，外部调度器应触发降级链路。\n');
    process.exit(1);
  }
}

// ──────────────────────────────────────────────
// 4. 全局未捕获异常兜底
// ──────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('\n✗ [firecrawl_scraper] 未捕获异常：', err.message);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('\n✗ [firecrawl_scraper] 未处理的 Promise 拒绝：', reason);
  process.exit(1);
});

// ──────────────────────────────────────────────
// 5. 启动
// ──────────────────────────────────────────────
scrape();
