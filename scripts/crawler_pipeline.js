#!/usr/bin/env node

/**
 * scripts / crawler_pipeline.js
 *
 * 高可用多级降级路由抓取管道
 *
 * 用法：
 *   node scripts/crawler_pipeline.js <url>
 *
 * 四级降级路由引擎：
 *   第一梯队：真实浏览器  — agent_browser_scraper.js
 *   第二梯队：Firecrawl   — firecrawl_scraper.js
 *   第三梯队：本地 WebFetch — 内置轻量 fetch + HTML 清洗
 *   第四梯队：手动粘贴引导 — 红字提示 + exit(2)
 *
 * 退出码：
 *   0 — 任意梯队抓取成功
 *   1 — 子进程/脚本级错误（保留兼容）
 *   2 — 所有通道均失败（Orchestrator 感知后跳转长文模式）
 */

'use strict';

const { spawnSync } = require('child_process');
const fs   = require('fs');
const path = require('path');

// ──────────────────────────────────────────────
// 0. CLI 参数校验
// ──────────────────────────────────────────────
const url = process.argv[2];

if (!url) {
  console.error('✗ [crawler_pipeline] 缺少必要参数：<url>');
  console.error('  用法：node scripts/crawler_pipeline.js <url>');
  process.exit(1);
}

try {
  new URL(url);
} catch {
  console.error(`✗ [crawler_pipeline] 无效 URL：${url}`);
  process.exit(1);
}

// ──────────────────────────────────────────────
// 1. 路径常量
// ──────────────────────────────────────────────
const projectRoot = path.resolve(__dirname, '..');
const scriptsDir  = path.join(projectRoot, 'scripts');
const outputFile  = path.join(projectRoot, 'analyses', 'scraped_source.txt');

// ──────────────────────────────────────────────
// 2. ANSI 颜色工具
// ──────────────────────────────────────────────
const YELLOW = '\x1b[33m';
const RED    = '\x1b[31m';
const GREEN  = '\x1b[32m';
const RESET  = '\x1b[0m';
const BOLD   = '\x1b[1m';

function warnLog(msg) {
  console.log(`${YELLOW}${msg}${RESET}`);
}

function okLog(msg) {
  console.log(`${GREEN}${msg}${RESET}`);
}

function criticalLog(msg) {
  console.log(`${BOLD}${RED}${msg}${RESET}`);
}

// ──────────────────────────────────────────────
// 3. 确保输出目录存在
// ──────────────────────────────────────────────
const outputDir = path.dirname(outputFile);
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// ──────────────────────────────────────────────
// 4. 第三梯队：本地 WebFetch 兜底
// ──────────────────────────────────────────────
async function tier3WebFetch(targetUrl) {
  console.log('\n[crawler_pipeline] 第三梯队：本地 WebFetch 兜底');
  console.log(`[crawler_pipeline] 正在 GET ${targetUrl} …\n`);

  try {
    const controller = new AbortController();
    const timeoutId  = setTimeout(() => controller.abort(), 30_000); // 30 秒超时

    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.error(`✗ [crawler_pipeline] WebFetch 返回 HTTP ${response.status}`);
      return false;
    }

    const html = await response.text();

    if (!html || html.trim().length === 0) {
      console.error('✗ [crawler_pipeline] WebFetch 响应体为空');
      return false;
    }

    // ── HTML 清洗：正则剔除脚本、样式、标签等 ──
    let text = html;

    // 1. 移除 <script>...</script>（含内容）
    text = text.replace(/<script[\s\S]*?<\/script>/gi, '');

    // 2. 移除 <style>...</style>（含内容）
    text = text.replace(/<style[\s\S]*?<\/style>/gi, '');

    // 3. 移除 <head>...</head>（含内容）
    text = text.replace(/<head[\s\S]*?<\/head>/gi, '');

    // 4. 移除 <noscript>...</noscript>（含内容）
    text = text.replace(/<noscript[\s\S]*?<\/noscript>/gi, '');

    // 5. 移除所有 HTML 标签
    text = text.replace(/<[^>]+>/g, '');

    // 6. 解码常见 HTML 实体
    text = text
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

    // 7. 合并多余空白行，trim
    text = text
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!text || text.length < 20) {
      console.error('✗ [crawler_pipeline] WebFetch 清洗后正文过短，页面可能无有效内容');
      return false;
    }

    // 写入统一缓存
    fs.writeFileSync(outputFile, text, 'utf8');

    console.log('\n══════════════════════════════════════');
    okLog('✓ [crawler_pipeline] 第三梯队 (WebFetch) 抓取成功！');
    console.log(`  正文长度：${text.length} 字符`);
    console.log(`  缓存路径：analyses/scraped_source.txt`);
    console.log('══════════════════════════════════════\n');

    return true;

  } catch (err) {
    if (err.name === 'AbortError') {
      console.error('✗ [crawler_pipeline] WebFetch 请求超时（30s）');
    } else if (err.code === 'ENOTFOUND') {
      console.error(`✗ [crawler_pipeline] WebFetch DNS 解析失败：${err.hostname || targetUrl}`);
    } else if (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET') {
      console.error(`✗ [crawler_pipeline] WebFetch 网络错误：${err.code}`);
    } else {
      console.error(`✗ [crawler_pipeline] WebFetch 异常：${err.message}`);
    }
    return false;
  }
}

// ──────────────────────────────────────────────
// 5. 主流程：四级降级路由引擎
// ──────────────────────────────────────────────
async function main() {
  console.log('');
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║   🔄 高可用多级降级路由抓取管道              ║');
  console.log('╚══════════════════════════════════════════════╝');
  console.log(`\n  目标 URL：${url}`);
  console.log(`  开始时间：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}\n`);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 第一梯队：真实浏览器 (agent_browser_scraper.js)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  console.log('──────────────────────────────────────────────');
  console.log('🚀 [Tier 1] 第一梯队：真实浏览器 (agent-browser)');
  console.log('──────────────────────────────────────────────\n');

  const tier1 = spawnSync(
    'node',
    [path.join(scriptsDir, 'agent_browser_scraper.js'), url],
    {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 120_000,   // 120 秒超时
      shell: true,        // Windows 兼容
    }
  );

  // 打印子进程输出（如果有）
  if (tier1.stdout && tier1.stdout.trim()) {
    console.log(tier1.stdout.trim());
  }
  if (tier1.stderr && tier1.stderr.trim()) {
    console.error(tier1.stderr.trim());
  }

  if (tier1.status === 0) {
    okLog('\n✅ [Tier 1] 第一梯队抓取成功！管道正常结束。');
    process.exit(0);
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 第二梯队：Firecrawl 清洗服务
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  warnLog('\n⚠️  [Warning] 第一梯队 (agent-browser) 抓取失败，自动切换至第二梯队 (Firecrawl)...');
  console.log('');
  console.log('──────────────────────────────────────────────');
  console.log('🔥 [Tier 2] 第二梯队：Firecrawl 清洗服务');
  console.log('──────────────────────────────────────────────\n');

  const tier2 = spawnSync(
    'node',
    [path.join(scriptsDir, 'firecrawl_scraper.js'), url],
    {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 90_000,    // 90 秒超时
      shell: true,
    }
  );

  if (tier2.stdout && tier2.stdout.trim()) {
    console.log(tier2.stdout.trim());
  }
  if (tier2.stderr && tier2.stderr.trim()) {
    console.error(tier2.stderr.trim());
  }

  if (tier2.status === 0) {
    okLog('\n✅ [Tier 2] 第二梯队 (Firecrawl) 抓取成功！管道正常结束。');
    process.exit(0);
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 第三梯队：本地 WebFetch 兜底
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  warnLog('\n⚠️  [Warning] 第二梯队 (Firecrawl) 抓取失败，自动切换至第三梯队 (本地 WebFetch)...');
  console.log('');

  const tier3Success = await tier3WebFetch(url);

  if (tier3Success) {
    okLog('✅ [Tier 3] 第三梯队 (WebFetch) 抓取成功！管道正常结束。');
    process.exit(0);
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // 第四梯队：手动粘贴引导（全军覆没）
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  console.log('');
  console.log('──────────────────────────────────────────────');
  criticalLog('🚨 [CRITICAL] 所有抓取通道均已失败！请手动复制该网页文本，直接进入"长文模式"进行写作。');
  console.log('──────────────────────────────────────────────');
  console.log('');
  console.log('  失败链路：');
  console.log('    Tier 1 (agent-browser) → 失败');
  console.log('    Tier 2 (Firecrawl)     → 失败');
  console.log('    Tier 3 (WebFetch)      → 失败');
  console.log('');
  console.log('  Orchestrator 应将模式无缝跳转至长文录入状态。');
  console.log('');

  process.exit(2);
}

// ──────────────────────────────────────────────
// 6. 全局未捕获异常兜底（绝对不允许崩溃）
// ──────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  criticalLog(`\n✗ [crawler_pipeline] 未捕获异常：${err.message}`);
  criticalLog('🚨 [CRITICAL] 所有抓取通道均已失败！请手动复制该网页文本，直接进入"长文模式"进行写作。');
  process.exit(2);
});

process.on('unhandledRejection', (reason) => {
  criticalLog(`\n✗ [crawler_pipeline] 未处理的 Promise 拒绝：${reason}`);
  criticalLog('🚨 [CRITICAL] 所有抓取通道均已失败！请手动复制该网页文本，直接进入"长文模式"进行写作。');
  process.exit(2);
});

// ──────────────────────────────────────────────
// 7. 启动
// ──────────────────────────────────────────────
main();
